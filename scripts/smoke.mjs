// Run against the active Go server. Creates one demo pair. Never calls an AI.
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const base = process.env.DRIFTLAB_TEST_URL || 'http://127.0.0.1:8787'
async function request(path, method = 'GET', body) {
  const res = await fetch(base + '/api/runs' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  })
  assert.ok(res.ok, 'HTTP ' + res.status + ' ' + path)
  return res.json()
}
const run = await request('', 'POST', { mode: 'demo' })
const path = '/' + run.id
const end = Date.now() + 30000
while (Date.now() < end) {
  await wait(300)
  if ((await request(path + '/progress')).state !== 'running') break
}
const pair = await request(path)
assert.equal(pair.state, 'done')
const { A, B } = pair.stages
assert.deepEqual(A[0], B[0])
assert.ok(!A[1].input.user.includes(pair.brief))
assert.ok(B[1].input.user.endsWith(pair.brief))
assert.equal(A[1].findings[0].status, 'changed')
assert.equal(A[2].findings[1].status, 'added')
assert.equal(A[3].findings[0].status, 'missing')
assert.equal(A[3].findings[1].rule, A[2].findings[1].rule)
assert.ok(B.every((s) => s.findings[0].status === 'same'))
const edit = {
  lane: 'A',
  stage: 1,
  rule: 'R-01',
  revision: pair.revision,
  review: { status: 'review', sentence: 1, reason: 'Uji koreksi' },
}
const changed = await request(path + '/review', 'PATCH', edit)
assert.equal((await request(path)).stages.A[1].findings[0].review.status, 'review')
await request(path + '/review', 'PATCH', { ...edit, review: null, revision: changed.revision })
assert.ok(!(await request(path)).stages.A[1].findings[0].review)
assert.ok((await request('')).some((r) => r.id === run.id))
console.log('Demo, antrean tahap, input A/B, evaluasi, koreksi dan riwayat lulus untuk ' + run.id)
