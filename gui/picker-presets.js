// Bind every enabled and disabled member explicitly. Unrelated draft
// choices stay intact. No source identifiers go to the target contract.
function presetPlan(at) {
  const { members, refs } = at.mapping
  const { services } = at.snapshot
  const desired = new Set(at.desired)
  const rows = members.map(({ name, enabled }, index) => {
    const ref = refs[index]
    const target = services.find((item) => item.ref === ref)
    const duplicate = target && refs.indexOf(ref) !== refs.lastIndexOf(ref)
    const missing = !target && services.every((item) => item.name !== name)

    if (enabled) desired.add(ref)
    else desired.delete(ref)

    return { name, enabled, target, duplicate, missing }
  })
  const complete = rows.length > 0 && rows.every((row) => row.target && !row.duplicate)

  return { rows, desired: complete ? [...desired].sort() : undefined }
}

function presetCatalog(source) {
  if (!source?.server || !source.presets) return

  const names = Object.keys(source.presets).sort()
  const presets = []

  for (const name of names) {
    const members = []

    const entries = Object.entries(source.presets[name])

    for (const [key, value] of entries) {
      if (value !== 'enabled' && value !== 'disabled') return

      members.push({ name: key, enabled: value === 'enabled' })
    }
    presets.push({ name, members })
  }

  return { server: source.server, presets }
}

function renderMapping({ at, ui, view, button, label, t, picker, rows, actions, strong }) {
  const { services } = at.snapshot
  const catalog = at.catalog
  const mapping = at.mapping

  actions.push(button('back', t('Back'), () => picker.back(at)))

  if (!catalog) return t('OpenCode presets are unavailable. Reload preferences in Settings and try again.')

  if (catalog.presets.length === 0) return t('No saved presets yet.')

  rows.push(label('source', t('OpenCode presets · {{server}}', { server: catalog.server }), strong))

  if (!mapping) {
    for (const preset of catalog.presets) {
      rows.push(
        ui.row({ key: preset.name, gap: 8, w: 'full', align: 'center' }, [
          ui.col({ key: 'name', minW: 0, grow: 1 }, [label('title', preset.name, strong)]),
          button('map', t('Map services'), () => picker.selectPreset(at, preset)),
        ]),
      )
    }

    return t('Choose a preset. Only its on/off choices are used.')
  }

  const plan = presetPlan(at)
  const options = [
    { value: '', label: t('Choose a service') },
    ...services.map(({ name, kind, ref }) => ({ value: ref, label: [name, kind].filter(Boolean).join(' · ') })),
  ]

  rows.push(label('preset', mapping.name, strong))
  for (const [index, row] of plan.rows.entries()) {
    const text = t(row.enabled ? 'Include {{name}}' : 'Exclude {{name}}', { name: row.name })
    let note = t('Mapping required')

    if (row.target) note = row.target.name

    if (row.duplicate) note = t('Already mapped to another member.')

    if (row.missing) note = t('No exact name. Choose an equivalent service.')

    rows.push(
      ui.col({ key: `member-${index}`, w: 'full', gap: 4, py: 4 }, [
        label('intent', text, strong),
        ui.select({
          key: 'binding',
          label: text,
          maxW: 220,
          options,
          value: row.target?.ref ?? '',
          onChange: view.Handler((event) => picker.assign(at, index, event?.value ?? '')),
        }),
        label('target', note),
      ]),
    )
  }
  actions.push(button('preview', t('Review'), () => picker.review(at), !plan.desired))

  return t('Map every member once. Other choices stay unchanged. Authentication stays on the target host.')
}

module.exports = { presetPlan, presetCatalog, renderMapping }
