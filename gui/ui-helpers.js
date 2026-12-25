const { translate } = require('./i18n')

function pendingSwitch(view, ui, props) {
  const { key, label, checked, busy, disabled, onChange, t = translate } = props
  const child = busy
    ? ui.loader({ key: 'loader', size: 14, label: t('Updating {{label}}', { label }) })
    : ui.switch({
        key: 'switch',
        label,
        checked,
        disabled: disabled || busy,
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
    size: 'small',
    variant,
    disabled,
    onPress: onPress ? view.Handler(onPress) : undefined,
  })
}

function bookmarkAction(view, ui, props) {
  const { key, name, favorite, disabled, loading, onPress, t = translate } = props
  const label = t(favorite ? 'Unbookmark {{name}}' : 'Bookmark {{name}}', { name })

  if (loading)
    return ui.box({ key, w: 24, h: 24, center: true, shrink: false }, [ui.loader({ key: 'loader', size: 12, label })])

  return ui.button({
    key,
    w: 24,
    h: 24,
    pad: 0,
    size: 'small',
    variant: favorite ? 'ghost' : 'ghost-muted',
    text: favorite ? '★' : '☆',
    label,
    help: label,
    pressed: favorite,
    disabled,
    onPress: view.Handler(onPress),
  })
}

// Desktop's smallest native field has a fixed text size. Scale the editor
// and compensate its width so the text, caret and clear control stay aligned.
function searchField(ui, runtime, key, editor, folder = '') {
  const t = runtime.t
  const scale = 0.9
  const placeholder = folder ? t('Search in “{{folder}}”', { folder }) : t('Search MCP servers or groups')

  return ui.col({ key: `${key}-slot`, grow: 1, minW: 0, ...(key === 'filter' && { w: 'full', grow: 0 }) }, [
    ui.col({ key: 'scaled', w: `${100 / scale}%`, scale, origin: { x: 0, y: 0.5 } }, [
      ui.field({
        key,
        editor,
        label: t('Search MCP'),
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
  searchField,
  bookmarkAction,
  iconAction,
  pendingSwitch,
}
