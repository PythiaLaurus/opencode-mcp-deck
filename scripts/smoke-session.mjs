import assert from 'node:assert/strict'

export async function removeSmokeSession(request, sessionID) {
  assert.ok(typeof sessionID === 'string' && /^[a-zA-Z0-9_-]+$/u.test(sessionID))
  const path = `/api/session/${encodeURIComponent(sessionID)}`
  const archived = await request('PATCH', path, { archived: true })

  assert.ok(archived.ok, 'Could not archive isolated test session')
  const removed = await request('DELETE', path)

  assert.ok(removed.ok, 'Could not delete archived test session')
  const check = await request('GET', path)

  assert.equal(check.status, 404)
}
