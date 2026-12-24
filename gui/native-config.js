const PROTOCOLS = ['auto', 'legacy', '2026-07-28']
const TIMEOUT_FIELDS = ['startup', 'catalog', 'execution']
const BOOLEAN_FIELDS = ['disabled', 'codemode', 'pool']

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isPositiveInteger(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function sanitizeFields(value) {
  if (!isPlainObject(value)) return {}

  const fields = {}

  for (const key of BOOLEAN_FIELDS) {
    if (typeof value[key] === 'boolean') fields[key] = value[key]
  }

  if (PROTOCOLS.includes(value.protocol)) fields.protocol = value.protocol

  if (isPlainObject(value.timeout)) {
    const timeout = {}

    for (const key of TIMEOUT_FIELDS) {
      if (isPositiveInteger(value.timeout[key])) timeout[key] = value.timeout[key]
    }

    if (Object.keys(timeout).length > 0) fields.timeout = timeout
  }

  return fields
}

function sanitizeDocument(entry) {
  if (!entry || entry.type !== 'document' || !isPlainObject(entry.info)) return

  const rawServers = entry.info.mcp?.servers

  if (!isPlainObject(rawServers)) return

  const servers = {}

  for (const [name, raw] of Object.entries(rawServers)) {
    if (typeof name !== 'string' || !name || !isPlainObject(raw)) continue

    const definition = sanitizeFields(raw)

    if (raw.type === 'local' || raw.type === 'remote') definition.type = raw.type

    servers[name] = definition
  }

  if (Object.keys(servers).length === 0) return

  const document = { servers }

  if (typeof entry.path === 'string' && entry.path) document.path = entry.path

  return document
}

function nativeConfigEntries(entries) {
  if (!Array.isArray(entries)) return []

  return entries.flatMap((entry) => {
    const document = sanitizeDocument(entry)

    return document ? [document] : []
  })
}

function nativeConfigSignature(servers) {
  return JSON.stringify(
    (servers ?? []).map((server) => ({
      name: server.name,
      fields: server.fields,
      source: server.source,
      explicitFields: server.explicitFields,
    })),
  )
}

function triState(value) {
  if (typeof value !== 'boolean') return 'default'

  return value ? 'on' : 'off'
}

function buildNativeDraft(fields) {
  return {
    disabled: fields?.disabled === true,
    codemode: triState(fields?.codemode),
    pool: triState(fields?.pool),
    protocol: fields?.protocol ?? 'default',
  }
}

function nativeTimeoutText(fields) {
  return Object.fromEntries(
    TIMEOUT_FIELDS.map((field) => [
      field,
      typeof fields?.timeout?.[field] === 'number' ? String(fields.timeout[field]) : '',
    ]),
  )
}

function nativeFieldExplicit(explicitFields, field) {
  const fields = explicitFields ?? {}

  if (field.startsWith('timeout.')) {
    const key = field.slice('timeout.'.length)

    return isPositiveInteger(fields.timeout?.[key])
  }

  if (field === 'protocol') return typeof fields.protocol === 'string'

  return typeof fields[field] === 'boolean'
}

function nativeFieldHasValue(fields, field) {
  if (field.startsWith('timeout.')) {
    const key = field.slice('timeout.'.length)

    return isPositiveInteger(fields?.timeout?.[key])
  }

  if (field === 'protocol') return typeof fields?.protocol === 'string'

  return typeof fields?.[field] === 'boolean'
}

function selectedBoolean(value) {
  if (value === 'on') return true

  if (value === 'off') return false

  return null
}

function inheritedClearError(field) {
  return {
    field,
    message: 'Inherited value cannot be cleared here. Enter an explicit value to override it.',
  }
}

function validateBooleanField(fields, draft, explicitFields, field, patch, changes, errors) {
  const original = typeof fields?.[field] === 'boolean' ? fields[field] : null
  const selected = selectedBoolean(draft[field])

  if (selected === original) return

  if (selected === null && original !== null && !nativeFieldExplicit(explicitFields, field)) {
    errors.push(inheritedClearError(field))

    return
  }

  patch[field] = selected
  changes.push({ field, before: original, after: selected })
}

function validateProtocolField(fields, draft, explicitFields, patch, changes, errors) {
  const original = fields?.protocol ?? null
  const selected = draft.protocol === 'default' ? null : draft.protocol

  if (selected === original) return

  if (selected === null && original !== null && !nativeFieldExplicit(explicitFields, 'protocol')) {
    errors.push(inheritedClearError('protocol'))

    return
  }

  if (selected !== null && !PROTOCOLS.includes(selected)) {
    errors.push({ field: 'protocol', message: 'Choose a supported MCP protocol.' })

    return
  }

  patch.protocol = selected
  changes.push({ field: 'protocol', before: original, after: selected })
}

function validateTimeoutField(fields, timeoutText, explicitFields, timeoutPatch, field, changes, errors) {
  const original = typeof fields?.timeout?.[field] === 'number' ? fields.timeout[field] : null
  const raw = String(timeoutText?.[field] ?? '').trim()
  let selected = null

  if (raw) {
    if (!/^[1-9]\d*$/u.test(raw) || !Number.isSafeInteger(Number(raw))) {
      errors.push({
        field: `timeout.${field}`,
        message: 'Enter a positive whole number of milliseconds or leave it empty.',
      })

      return
    }

    selected = Number(raw)
  }

  if (selected === original) return

  const name = `timeout.${field}`

  if (selected === null && original !== null && !nativeFieldExplicit(explicitFields, name)) {
    errors.push(inheritedClearError(name))

    return
  }

  timeoutPatch[field] = selected
  changes.push({ field: name, before: original, after: selected })
}

function nativeConfigValidation(fields, draft, timeoutText, explicitFields) {
  const patch = {}
  const changes = []
  const errors = []
  const explicit = explicitFields ?? fields ?? {}
  const originalDisabled = fields?.disabled === true

  if (draft.disabled !== originalDisabled) {
    patch.disabled = draft.disabled
    changes.push({ field: 'disabled', before: originalDisabled, after: draft.disabled })
  }

  validateBooleanField(fields, draft, explicit, 'codemode', patch, changes, errors)
  validateBooleanField(fields, draft, explicit, 'pool', patch, changes, errors)
  validateProtocolField(fields, draft, explicit, patch, changes, errors)

  const timeoutPatch = {}

  for (const field of TIMEOUT_FIELDS)
    validateTimeoutField(fields, timeoutText, explicit, timeoutPatch, field, changes, errors)

  if (Object.keys(timeoutPatch).length > 0) patch.timeout = timeoutPatch

  return { patch, changes, errors }
}

function nativeErrorMessage(message, t) {
  if (typeof message !== 'string' || !message) return ''

  const exact = t(message)

  if (exact !== message) return exact

  let match = /^Cannot clear (.+) because it is not set in this source file\.$/u.exec(message)

  if (match) return t('Cannot clear {{field}} because it is not set in this source file.', { field: match[1] })

  match = /^MCP server "(.+)" is not defined in this file\. Refresh and try again\.$/u.exec(message)

  if (match)
    return t('MCP server "{{server}}" is not defined in this file. Refresh and try again.', {
      server: match[1],
    })

  return message
}

module.exports = {
  PROTOCOLS,
  TIMEOUT_FIELDS,
  buildNativeDraft,
  nativeConfigEntries,
  nativeConfigSignature,
  nativeConfigValidation,
  nativeErrorMessage,
  nativeFieldExplicit,
  nativeFieldHasValue,
  nativeTimeoutText,
}
