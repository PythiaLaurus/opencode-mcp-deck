function formatMessage(template, args) {
  return String(template).replaceAll(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_, key) => {
    const value = args?.[key]

    return value === undefined || value === null ? '' : String(value)
  })
}

function translate(key, args) {
  return formatMessage(key, args)
}

function createTranslator(service) {
  return (key, args) => {
    if (!service || typeof service.T !== 'function') return translate(key, args)

    if (typeof service.Has === 'function' && !service.Has(key)) return translate(key, args)

    return service.T(key, args)
  }
}

module.exports = { createTranslator, formatMessage, translate }
