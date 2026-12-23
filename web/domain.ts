export const lanes = ['A', 'B'] as const
export type Lane = (typeof lanes)[number]
export const roles = ['Product Manager', 'Architect', 'Developer', 'QA']
export const contextNames = {
  A: 'Hanya hasil tahap sebelumnya',
  B: 'Hasil tahap sebelumnya + brief asli',
}
export const labels = {
  same: 'Sesuai',
  changed: 'Berubah',
  missing: 'Hilang',
  added: 'Ditambahkan',
  review: 'Perlu ditinjau',
  ignored: 'Diabaikan',
}
export type Status = keyof typeof labels
export type Judgment = { status: Status; sentence: number; reason: string }
export type Finding = Judgment & { rule: string; review?: Judgment }
export type Stage = {
  state: 'pending' | 'running' | 'done' | 'failed' | 'skipped'
  input: { system: string; user: string }
  lines: string[]
  findings: Finding[]
  error?: string
}
export type Meta = {
  id: string
  created: number
  mode: 'demo' | 'live'
  model: string
  state: 'running' | 'done' | 'failed'
  revision: number
}
export type Run = Meta & { brief: string; stages: Record<Lane, Stage[]> }
export type Place = { lane: Lane; stage: number; rule: string }
export type Correction = Place & { review: Judgment | null; revision: number }
export const judged = (f: Finding) => f.review ?? f

export function trace(r: Run, lane: Lane) {
  let last: Status = 'same'
  const seen = new Set<string>()
  const events: Place[] = []
  let uncertain = 0,
    qa: Status | undefined
  r.stages[lane].forEach((s, stage) => {
    if (s.state !== 'done') return
    for (const f of s.findings) {
      const { status } = judged(f)
      if (status === 'review') uncertain++
      if (f.rule === 'R-01') {
        if (stage === 3) qa = status
        if (status !== last && (status === 'changed' || status === 'missing'))
          events.push({ lane, stage, rule: f.rule })
        if (status !== 'review') last = status
      } else if (status === 'added' && !seen.has(f.rule)) {
        seen.add(f.rule)
        events.push({ lane, stage, rule: f.rule })
      }
    }
  })
  return { events, added: seen.size, uncertain, qa }
}

export function eventsFor(r: Run) {
  // A shared PM event has only one source even though it appears in both columns.
  return lanes
    .flatMap((lane) => trace(r, lane).events)
    .filter((p) => p.stage !== 0 || p.lane === 'A')
    .sort((a, b) => a.stage - b.stage)
}

export function source(r: Run, p: Place) {
  const stages = r.stages[p.lane]
  for (let i = p.stage - 1; i >= 0; i--) {
    const prev = stages[i].findings.find((f) => f.rule === p.rule)
    if (prev && judged(prev).sentence) return { stage: i, sentence: judged(prev).sentence }
  }
  return null
}

// Compare tokens, keeping original offsets for faithful highlighting. Only the
// displayed source string is ever used as evidence, including punctuation.
export function difference(before: string, after: string) {
  const tokenize = (s: string) =>
    Array.from(s.matchAll(/[\p{L}\p{N}]+/gu), (m) => ({
      at: m.index!,
      word: m[0].toLocaleLowerCase('id'),
      length: m[0].length,
    }))
  const a = tokenize(before),
    b = tokenize(after)
  const grid = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      grid[i][j] =
        a[i].word === b[j].word ? 1 + grid[i + 1][j + 1] : Math.max(grid[i + 1][j], grid[i][j + 1])
  let i = 0,
    j = 0
  const old = new Set(a),
    fresh = new Set(b)
  while (i < a.length && j < b.length) {
    if (a[i].word === b[j].word) {
      old.delete(a[i++])
      fresh.delete(b[j++])
    } else if (grid[i + 1][j] > grid[i][j + 1]) i++
    else j++
  }
  return { old: [...old], fresh: [...fresh] }
}

export function reviewCopy(run: Run, c: Correction): Run {
  if (c.revision !== run.revision) throw Error('Data sudah berubah. Muat ulang sebelum menyimpan.')
  const next = structuredClone(run)
  for (const lane of c.stage === 0 ? lanes : [c.lane]) {
    const f = next.stages[lane][c.stage].findings.find((v) => v.rule === c.rule)!
    if (c.review) f.review = c.review
    else delete f.review
  }
  next.revision++
  return next
}

export function timeLabel(m: Meta) {
  return m.created
    ? new Date(m.created).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' })
    : 'Contoh bawaan'
}
