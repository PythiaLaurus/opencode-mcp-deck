const { translate } = require('./i18n')

// Desktop can treat a whole Windows path as one word even with wrap enabled.
// Allow breaks at directory boundaries and within very long components without
// adding invisible characters to the path.
function pathParts(path) {
  return path.match(/[^/\\]{0,18}[/\\]|[^/\\]{1,18}/gu) ?? [path]
}

// Native settings titles wrap at word boundaries. Only the rendered title
// gets break opportunities; actions and filtering use the original name.
function presetTitle(name) {
  return name.replaceAll(/(\S{15}[^\s\u{200D}])(?=[^\s\p{Mark}\p{Emoji_Modifier}\u{200D}])/gu, '$1\u{200B}')
}

// Rune exposes pane width but no text measurement. Reserve the side padding,
// search icon and localized prompt, then estimate the scaled field's glyphs.
function folderHint(folder, width) {
  const available = width - 124
  let used = 0
  let prefix = ''

  for (const char of folder) {
    if (/[iljtfr .-]/u.test(char)) used += 5
    else if (/[a-z0-9_]/u.test(char) && char !== 'm' && char !== 'w') used += 8
    else if (/[A-Z]/u.test(char)) used += 9.5
    else used += 14

    if (used > available) return `${prefix}…`

    if (used <= available - 14) prefix += char
  }

  return folder
}

function sourceText(ui, path, props) {
  if (path.length <= 32) return ui.text(path, props)

  return ui.row(
    { key: props.key, w: 'full', minW: 0, gap: 0, wrap: true, label: path },
    pathParts(path).map((part, index) => ui.text(part, { ...props, key: String(index) })),
  )
}

function pendingSwitch(view, ui, props) {
  const { key, label, checked, busy, disabled, onChange, t = translate } = props
  const child = busy
    ? ui.loader({ key: 'loader', size: 14, label: t('Updating {{label}}', { label }) })
    : ui.switch({
        key: 'switch',
        label,
        checked,
        disabled: Boolean(disabled || busy),
        onChange: view.Handler((event) => {
          if (!busy && !disabled) onChange(Boolean(event?.checked))
        }),
      })

  return ui.box({ key, w: 34, h: 24, center: true, shrink: false }, [child])
}

function iconAction(view, ui, props) {
  const { key, icon, label, disabled, loading, variant = 'ghost-muted', onPress } = props

  if (loading)
    return ui.box({ key, w: 24, h: 24, center: true, shrink: false }, [ui.loader({ key: 'loader', size: 14, label })])

  return ui.iconButton({
    key,
    icon,
    label,
    help: label,
    color: props.color,
    size: 'small',
    variant,
    disabled,
    onPress: onPress ? view.Handler(onPress) : undefined,
  })
}

// Desktop's smallest native field has a fixed text size. Scale the editor
// and compensate its width so the text, caret and clear control stay aligned.
function searchField(ui, runtime, key, editor, folder = '', width = 340) {
  const t = runtime.t
  const scale = 0.9
  const placeholder = folder
    ? t('Search in {{folder}}', { folder: folderHint(folder, width) })
    : t('Search MCP servers or groups')

  return ui.col({ key: `${key}-slot`, grow: 1, minW: 0, ...(key === 'filter' && { w: 'full', grow: 0 }) }, [
    ui.col({ key: 'scaled', w: `${100 / scale}%`, scale, origin: { x: 0, y: 0.5 } }, [
      ui.field({
        key,
        editor,
        label: folder ? placeholder : t('Search MCP'),
        placeholder,
        size: 'small',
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
  presetTitle,
  sourceText,
  searchField,
  iconAction,
  pendingSwitch,
}
