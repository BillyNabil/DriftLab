import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { difference, eventsFor, trace, source, reviewCopy } from './domain.ts'
import type { Run } from './domain.ts'
const example: Run = JSON.parse(execFileSync('go', ['run', './cmd/example'], { encoding: 'utf8' }))

test('separates novel changes from carried requirements', () => {
  assert.deepEqual(eventsFor(example), [
    { lane: 'A', stage: 1, rule: 'R-01' },
    { lane: 'A', stage: 2, rule: 'N-01' },
    { lane: 'A', stage: 3, rule: 'R-01' },
  ])
  assert.equal(trace(example, 'A').qa, 'missing')
  assert.equal(trace(example, 'A').added, 1)
  assert.equal(trace(example, 'B').qa, 'same')
  assert.equal(trace(example, 'B').events.length, 0)
  assert.deepEqual(source(example, { lane: 'A', stage: 3, rule: 'R-01' }), {
    stage: 2,
    sentence: 1,
  })
  assert.deepEqual(source(example, { lane: 'A', stage: 3, rule: 'N-01' }), {
    stage: 2,
    sentence: 2,
  })
})
test('diff highlights the deleted word and keeps exact source offsets', () => {
  const [pm, arch] = example.stages.A
  const result = difference(pm.lines[0], arch.lines[0])
  assert.deepEqual(result.fresh, [])
  assert.equal(result.old.length, 1)
  const { at, length } = result.old[0]
  assert.equal(pm.lines[0].slice(at, at + length), 'otomatis')
})
test('corrections are reversible and a PM correction is shared', () => {
  const change = {
    revision: 1,
    lane: 'A' as const,
    stage: 0,
    rule: 'R-01',
    review: { status: 'changed' as const, sentence: 1, reason: 'review' },
  }
  const next = reviewCopy(example, change)
  assert.equal(next.stages.B[0].findings[0].review?.status, 'changed')
  assert.equal(next.stages.A[0].findings[0].status, 'same')
  assert.equal(eventsFor(next).filter((p) => p.stage === 0).length, 1)
  assert.throws(() => reviewCopy(next, change))
  const restored = reviewCopy(next, { ...change, review: null, revision: 2 })
  assert.deepEqual(eventsFor(restored), eventsFor(example))
})
test('failure or pending QA means no coverage measurement, not missing', () => {
  for (const state of ['pending', 'failed', 'skipped', 'running'] as const) {
    const r = structuredClone(example)
    r.stages.A[3].state = state
    assert.equal(trace(r, 'A').qa, undefined)
    assert.equal(eventsFor(r).length, 2)
  }
})
