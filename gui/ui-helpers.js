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

module.exports = {
  bookmarkAction,
  iconAction,
  pendingSwitch,
}
