import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Columns2,
  Download,
  FlaskConical,
  History,
  LoaderCircle,
  Moon,
  Play,
  RotateCw,
  Sparkles,
  Sun,
} from 'lucide-react'
import { Badge, Brief, Compare } from './Compare.tsx'
import { Dialog, Evidence } from './Evidence.tsx'
import type { Panel } from './Evidence.tsx'
import { data, remember, standalone, stored } from './data.ts'
import type { Meta, Run } from './domain.ts'
import { contextNames, lanes, roles, timeLabel, trace } from './domain.ts'
import './style.css'

function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 36 36" width="35" height="35" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="var(--brand)" />
        <path d="M8 23h3c9 0 5-13 14-13h3" stroke="white" strokeWidth="3.3" strokeLinecap="round" />
        <path
          d="M8 14h3c8.5 0 6 12 14 12h3"
          stroke="#acb2ff"
          strokeWidth="3.3"
          strokeLinecap="round"
        />
        <circle cx="27" cy="10" r="3.1" fill="white" />
        <circle cx="27" cy="26" r="3.1" fill="#acb2ff" />
      </svg>
      DriftLab
    </div>
  )
}
function stateTitle(state: Meta['state']) {
  return { done: 'Selesai', running: 'Berjalan', failed: 'Ada tahap gagal' }[state]
}
function Guide() {
  return (
    <div className="dialog-body guide">
      <p>
        Telusuri satu aturan dari Product Manager sampai QA. Kedua eksperimen memakai hasil PM yang
        sama.
      </p>
      <p>
        <b>Eksperimen A</b> meneruskan hasil terakhir saja. Di <b>eksperimen B</b>, setiap agent
        juga menerima brief asli. Pilih <b>Lihat input</b> untuk memeriksa perbedaannya.
      </p>
      <ul>
        <li>
          <Badge status="same" />
          Makna tetap terjaga.
        </li>
        <li>
          <Badge status="changed" />
          Syarat atau cakupan berubah.
        </li>
        <li>
          <Badge status="added" />
          Muncul aturan di luar brief.
        </li>
        <li>
          <Badge status="missing" />
          Aturan asli tidak ditemukan.
        </li>
        <li>
          <Badge status="review" />
          Penilaian perlu diperiksa.
        </li>
      </ul>
      <p>
        Klik status atau kalimat untuk membuka bukti. Kata <del>dicoret</del> hilang dari tahap
        sebelumnya. Sorotan <ins>biru</ins> menandai tambahan. Buka kutipan untuk membaca teks
        sumber tanpa anotasi.
      </p>
      <p className="secondary">
        Mode demo memakai contoh teranotasi tanpa API key. Hasil simulasi dan koreksi tersimpan di{' '}
        {standalone ? 'browser ini' : 'server lokal'}. Jalankan ulang untuk membuat pasangan baru.
      </p>
    </div>
  )
}
function exportRun(r: Run) {
  const summary = Object.fromEntries(lanes.map((lane) => [lane, trace(r, lane)]))
  const file = new Blob([JSON.stringify({ ...r, roles, contextNames, summary }, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = 'driftlab-' + r.id + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function App() {
  const [dark, setDark] = useState(() => stored('theme') === 'dark')
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState('')
  const [warn, setWarn] = useState(false)
  const [history, setHistory] = useState<Meta[] | null>(null)
  const [config, setConfig] = useState({ live: false, model: '' })
  const [dialog, setDialog] = useState<'help' | 'start' | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [mode, setMode] = useState<Meta['mode']>('demo')
  const [busy, setBusy] = useState(false)
  const close = () => {
    setDialog(null)
    setPanel(null)
  }
  const show = useCallback((pair: Run) => {
    setRun(pair)
    remember('current', pair.id)
    setHistory(null)
    setError('')
    setDialog(null)
    setPanel(null)
    window.scrollTo({ top: 0 })
  }, [])
  const load = useCallback(
    async (id: string) => {
      try {
        show(await data.get(id))
      } catch (e) {
        if (id !== 'contoh') {
          try {
            show(await data.get('contoh'))
            return
          } catch {
            /* show the original error */
          }
        }
        setError((e as Error).message)
      }
    },
    [show],
  )
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    remember('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    void load(stored('current') ?? 'contoh')
    data
      .config()
      .then(setConfig)
      .catch(() => setConfig({ live: false, model: '' }))
    const warning = () => setWarn(true)
    window.addEventListener('driftlab-storage-error', warning)
    return () => window.removeEventListener('driftlab-storage-error', warning)
  }, [load])
  useEffect(() => {
    if (!run || run.state !== 'running') return
    let live = true
    let timer = 0
    async function update() {
      try {
        const next = await data.refresh(run!)
        if (live) {
          setError('')
          setRun(next)
        }
      } catch (e) {
        if (live) setError((e as Error).message)
      }
      if (live) timer = window.setTimeout(update, 750)
    }
    timer = window.setTimeout(update, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [run])
  useEffect(() => {
    if (!history?.some((m) => m.state === 'running')) return
    let active = true
    const timer = window.setTimeout(() => {
      data
        .list()
        .then((list) => {
          if (active) setHistory(list)
        })
        .catch((e) => {
          if (active) setError(e.message)
        })
    }, 1000)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [history])
  const browse = async () => {
    try {
      setHistory(await data.list())
      setError('')
      window.scrollTo({ top: 0 })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const start = async () => {
    setBusy(true)
    try {
      show(await data.start(mode))
    } catch (e) {
      setDialog(null)
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const running = run?.state === 'running'
  return (
    <>
      <header className="topbar">
        <div className="wrap between">
          <div className="row main-nav">
            <Brand />
            <nav>
              <button aria-current={!history ? 'page' : undefined} onClick={() => setHistory(null)}>
                <Columns2 />
                Perbandingan
              </button>
              <button aria-current={history ? 'page' : undefined} onClick={browse}>
                <History />
                Riwayat
              </button>
            </nav>
          </div>
          <div className="row assist">
            <button className="help" onClick={() => setDialog('help')} aria-label="Panduan">
              <BookOpen />
              <span>Panduan</span>
            </button>
            <span className="divider" />
            <button
              className="icon-btn"
              onClick={() => setDark(!dark)}
              aria-label={dark ? 'Mode terang' : 'Mode gelap'}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {error && (
          <div className="banner error" role="alert">
            {error}{' '}
            <button className="text-btn" onClick={() => location.reload()}>
              Muat ulang
            </button>
          </div>
        )}
        {warn && (
          <div role="alert" className="banner">
            Penyimpanan browser tidak tersedia. Ekspor hasil sebelum menutup halaman.
          </div>
        )}
        {history ? (
          <section>
            <div className="title between">
              <h1>Riwayat eksperimen</h1>
              <button className="btn" onClick={() => setHistory(null)}>
                <ArrowLeft />
                Kembali
              </button>
            </div>
            <div className="history">
              {history.map((m) => (
                <button key={m.id} onClick={() => load(m.id)}>
                  <div className="history-icon">
                    {m.mode === 'demo' ? <FlaskConical /> : <Sparkles />}
                  </div>
                  <div>
                    <h3>{timeLabel(m)}</h3>
                    <span className="secondary">
                      {m.mode === 'demo' ? 'Demo' : m.model}
                      {m.created ? ' · ' + m.id.slice(0, 8) : ''}
                    </span>
                  </div>
                  {m.id === run?.id && (
                    <span className="current-run">
                      <Check size={14} />
                      Dipilih
                    </span>
                  )}
                  <span className="secondary history-state">{stateTitle(m.state)}</span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
          </section>
        ) : run ? (
          <>
            <div className="between title">
              <div className="row title-label">
                <h1>Perbandingan eksperimen</h1>
                <span className="mode" title={timeLabel(run)}>
                  {run.mode === 'demo' ? (
                    <>
                      <FlaskConical size={14} />
                      Mode demo
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      {run.model}
                    </>
                  )}
                </span>
              </div>
              <div className="row page-actions">
                <button className="btn" onClick={() => exportRun(run)}>
                  <Download />
                  Ekspor JSON
                </button>
                <button
                  className="btn primary"
                  disabled={running}
                  onClick={() => {
                    setMode('demo')
                    setDialog('start')
                  }}
                >
                  {running ? <LoaderCircle className="spin" /> : <RotateCw />}
                  {running ? 'Memproses…' : 'Jalankan ulang'}
                </button>
              </div>
            </div>
            <Brief text={run.brief} />
            {running && (
              <div className="banner progress" role="status">
                <LoaderCircle className="spin" size={16} />
                {run.mode === 'demo' ? 'Memutar ulang contoh' : 'Menjalankan agent'}
                {lanes.map((l) => (
                  <strong key={l}>
                    {l} · {run.stages[l].filter((s) => s.state === 'done').length}/4
                  </strong>
                ))}
              </div>
            )}
            {run.state === 'failed' && (
              <p className="banner error">
                Sebagian tahap gagal. Tahap yang dilewati tidak dinilai sebagai aturan hilang.
              </p>
            )}
            <Compare key={run.id} run={run} open={(p, tab = 'detail') => setPanel({ ...p, tab })} />
            <footer className="between">
              <span>
                {run.mode === 'demo'
                  ? 'Data contoh teranotasi · Tanpa panggilan AI'
                  : run.model + ' · Suhu 0'}
              </span>
              <span>{timeLabel(run)}</span>
            </footer>
          </>
        ) : (
          !error && (
            <div className="empty">
              <LoaderCircle className="spin" />
            </div>
          )
        )}
      </main>
      {dialog === 'help' && (
        <Dialog name="Panduan DriftLab" close={close}>
          <Guide />
        </Dialog>
      )}
      {dialog === 'start' && (
        <Dialog name="Jalankan ulang eksperimen" close={close}>
          <div className="dialog-body start">
            <p>
              Pilih sumber hasil untuk pasangan A dan B yang baru. Hasil sebelumnya tetap ada di
              Riwayat.
            </p>
            <label className={'choice ' + (mode === 'demo' ? 'chosen' : '')}>
              <input
                type="radio"
                name="mode"
                value="demo"
                checked={mode === 'demo'}
                onChange={() => setMode('demo')}
              />
              <span>
                <b>Mode demo</b>
                <small>Putar ulang contoh dari PM sampai QA tanpa API key.</small>
              </span>
            </label>
            <label className={'choice ' + (mode === 'live' ? 'chosen' : '')}>
              <input
                type="radio"
                name="mode"
                value="live"
                disabled={!config.live}
                checked={mode === 'live'}
                onChange={() => setMode('live')}
              />
              <span>
                <b>Model AI {config.live ? '· ' + config.model : ''}</b>
                <small>
                  {config.live
                    ? 'Mengirim brief dan hasil ke penyedia AI. Satu pasangan bisa memakai hingga 14 permintaan berbayar.'
                    : 'Jalankan server Go dengan DRIFTLAB_API_KEY untuk mengaktifkan mode ini.'}
                </small>
              </span>
            </label>
            <div className="modal-actions">
              <button className="btn" onClick={close}>
                Batal
              </button>
              <button className="btn primary" disabled={busy} onClick={start}>
                <Play />
                {mode === 'demo' ? 'Mulai demo' : 'Jalankan dengan AI'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {panel && run && (
        <Evidence
          key={[panel.lane, panel.stage, panel.rule, panel.tab].join('-')}
          initial={panel}
          run={run}
          close={close}
          switchPanel={setPanel}
          save={async (c) => {
            const updated = await data.correct(run.id, c)
            setRun((active) => (active?.id === updated.id ? updated : active))
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
