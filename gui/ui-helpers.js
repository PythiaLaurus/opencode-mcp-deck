const { translate } = require('./i18n')

// Desktop can treat a whole Windows path as one word even with wrap enabled.
// Allow breaks at directory boundaries and within very long components without
// adding invisible characters to the path.
function pathParts(path) {
  return path.match(/[^/\\]{0,18}[/\\]|[^/\\]{1,18}/gu) ?? [path]
}

function sourceText(ui, path, props) {
  if (path.length <= 32) return ui.text(path, props)

  return ui.row(
    { key: props.key, w: 'full', minW: 0, gap: 0, wrap: true, label: path },
    pathParts(path).map((part, index) => ui.text(part, { ...props, key: String(index) })),
  )
}

function touchTarget(narrow) {
  return narrow ? { minW: 44, minH: 44 } : {}
}

function groupIndent(depth, narrow) {
  if (depth <= 0 || (narrow && depth > 3)) return {}

  return { pl: narrow ? 8 : 28 }
}

function pendingSwitch(view, ui, props) {
  const { key, label, checked, busy, disabled, onChange, t = translate } = props
  const child = busy
    ? ui.loader({ key: 'loader', size: 14, label: t('Updating {{label}}', { label }) })
    : ui.switch({
        key: 'switch',
        ...touchTarget(props.narrow),
        label,
        checked,
        disabled: disabled || busy,
        onChange: view.Handler((event) => {
          if (!busy && !disabled) onChange(Boolean(event?.checked))
        }),
      })

  return ui.box({ key, w: props.narrow ? 44 : 34, h: props.narrow ? 44 : 24, center: true, shrink: false }, [child])
}

function iconAction(view, ui, props) {
  const { key, icon, label, disabled, loading, variant = 'ghost-muted', onPress } = props

  if (loading)
    return ui.box({ key, w: props.narrow ? 44 : 24, h: props.narrow ? 44 : 24, center: true, shrink: false }, [
      ui.loader({ key: 'loader', size: 14, label }),
    ])

  return ui.iconButton({
    key,
    icon,
    label,
    help: label,
    size: props.narrow ? 'normal' : 'small',
    ...touchTarget(props.narrow),
    variant,
    disabled,
    onPress: onPress ? view.Handler(onPress) : undefined,
  })
}

// Desktop's smallest native field has a fixed text size. Scale the editor
// and compensate its width so the text, caret and clear control stay aligned.
function searchField(ui, runtime, key, editor, folder = '') {
  const t = runtime.t
  const narrow = runtime.isNarrow?.()
  const scale = narrow ? 1 : 0.9
  const placeholder = folder ? t('Search in {{folder}}', { folder }) : t('Search MCP servers or groups')

  return ui.col({ key: `${key}-slot`, grow: 1, minW: 0, ...((narrow || key === 'filter') && { w: 'full', grow: 0 }) }, [
    ui.col({ key: 'scaled', w: `${100 / scale}%`, scale, origin: { x: 0, y: 0.5 } }, [
      ui.field({
        key,
        editor,
        label: t('Search MCP'),
        placeholder,
        size: narrow ? 'normal' : 'small',
        ...(narrow && { minH: 44 }),
        icon: 'magnifying-glass',
        clearable: editor.Text().length > 0,
        w: 'full',
        ...(folder && { help: runtime.folderPath() }),
      }),
    ]),
  ])
}

module.exports = {
  pathParts,
  touchTarget,
  groupIndent,
  sourceText,
  searchField,
  iconAction,
  pendingSwitch,
}
