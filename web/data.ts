import { lanes, reviewCopy } from './domain.ts'
import type { Run, Meta, Correction } from './domain.ts'

declare const __EXAMPLE__: Run
export const example = __EXAMPLE__
export const standalone = location.protocol === 'file:' || /\/Demo\.html$/i.test(location.pathname)
const storageKey = 'driftlab-v1/'
const memory = new Map<string, string>()
export function stored(key: string) {
  if (memory.has(key)) return memory.get(key)!
  try {
    return localStorage.getItem(storageKey + key)
  } catch {
    return memory.get(key) ?? null
  }
}
export function remember(key: string, value: string) {
  try {
    localStorage.setItem(storageKey + key, value)
    memory.delete(key)
  } catch {
    memory.set(key, value)
    return false
  }
  return true
}
function readOffline(): Run[] {
  const saved = stored('pairs')
  return saved ? JSON.parse(saved) : [example]
}
function writeOffline(pairs: Run[]) {
  if (!remember('pairs', JSON.stringify(pairs)))
    window.dispatchEvent(new Event('driftlab-storage-error'))
}

// The portable demo replays fixed data according to elapsed time. Reloading
// midway does not reveal outputs for stages which have not been reached.
function replay(r: Run): Run {
  if (r.state !== 'running') return r
  const n = Math.min(4, Math.max(0, Math.floor((Date.now() - r.created) / 850)))
  const out = structuredClone(r)
  out.revision = n + 1
  if (n === 4) out.state = 'done'
  for (const lane of lanes)
    out.stages[lane].forEach((s, i) => {
      if (i >= n) {
        s.state = i === n ? 'running' : 'pending'
        if (i > n) s.input = { user: '', system: '' }
        s.lines = []
        s.findings = []
      }
    })
  return out
}

async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api/' + url, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw Error('Server DriftLab tidak merespons. Periksa koneksi lalu coba lagi.')
  }
  if (!res.ok) throw Error((await res.json().catch(() => ({}))).error ?? 'Permintaan gagal.')
  return res.json()
}

export const data = {
  config: async () =>
    standalone ? { live: false, model: '' } : api<{ live: boolean; model: string }>('config'),
  list: async (): Promise<Meta[]> => (standalone ? readOffline().map(replay) : api('runs')),
  async get(id: string): Promise<Run> {
    if (!standalone) return api('runs/' + id)
    const r = readOffline().find((v) => v.id === id)
    if (!r) throw Error('Eksperimen tidak ditemukan.')
    return replay(r)
  },
  async refresh(current: Run): Promise<Run> {
    if (!standalone) {
      const meta = await api<Meta>('runs/' + current.id + '/progress')
      if (meta.revision <= current.revision) return current
    }
    return data.get(current.id)
  },
  async start(mode: Meta['mode']): Promise<Run> {
    if (!standalone) return api('runs', 'POST', { mode })
    if (mode !== 'demo') throw Error('Gunakan server Go untuk menjalankan model.')
    const r = structuredClone(example)
    r.id = crypto.randomUUID().replaceAll('-', '').slice(0, 20)
    r.created = Date.now()
    r.state = 'running'
    writeOffline([r, ...readOffline()])
    return replay(r)
  },
  async correct(id: string, c: Correction): Promise<Run> {
    if (!standalone) return api('runs/' + id + '/review', 'PATCH', c)
    const pairs = readOffline()
    const i = pairs.findIndex((v) => v.id === id)
    const run = reviewCopy(replay(pairs[i]), c)
    pairs[i] = run
    writeOffline(pairs)
    return run
  },
}
