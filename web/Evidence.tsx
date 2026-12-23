import { useState, useRef, useEffect } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  FileSearch,
  MessageSquareText,
  RotateCcw,
  SquarePen,
  X,
} from 'lucide-react'
import { Badge } from './Compare.tsx'
import { difference, eventsFor, judged, labels, roles, source } from './domain.ts'
import type { Correction, Judgment, Place, Run, Status } from './domain.ts'

export function Dialog({
  name,
  children,
  close,
  drawer = false,
}: {
  name: string
  children: ReactNode
  close: () => void
  drawer?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dlg = ref.current!
    dlg.showModal()
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dlg.close()
      document.body.style.overflow = prior
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={drawer ? 'drawer' : 'modal'}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-content">
        <div className="dialog-head between">
          <h2>{name}</h2>
          <button className="icon-btn" aria-label="Tutup" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function highlight(text: string, parts: ReturnType<typeof difference>['old'], kind: string) {
  const out: ReactNode[] = []
  let from = 0
  for (let i = 0; i < parts.length; i++) {
    const { at, length } = parts[i]
    let end = at + length
    while (i + 1 < parts.length && !text.slice(end, parts[i + 1].at).trim()) {
      const next = parts[++i]
      end = next.at + next.length
    }
    out.push(
      text.slice(from, at),
      <mark className={kind} key={at}>
        {text.slice(at, end)}
      </mark>,
    )
    from = end
  }
  out.push(text.slice(from))
  return out
}

function Quote({
  name,
  lines,
  number,
  children,
}: {
  name: string
  lines: string[]
  number: number
  children?: ReactNode
}) {
  return (
    <details className="quote">
      <summary>
        <span className="between">
          <strong>
            {name}
            {number ? ' · Kalimat ' + number : ' · Hasil lengkap'}
          </strong>
          <ChevronDown size={16} />
        </span>
        {number > 0 ? (
          <span className="excerpt">{children ?? lines[number - 1]}</span>
        ) : (
          lines.map((line, i) => (
            <span className="excerpt" key={i}>
              {line}
            </span>
          ))
        )}
      </summary>
      <div className="source">
        <strong>Teks sumber</strong>
        <ol>
          {lines.map((line, i) => (
            <li className={i + 1 === number ? 'current' : ''} key={i}>
              {line}
            </li>
          ))}
        </ol>
      </div>
    </details>
  )
}

export type Panel = Place & { tab: 'detail' | 'input' }
type Props = {
  run: Run
  initial: Panel
  close: () => void
  switchPanel: (p: Panel) => void
  save: (c: Correction) => Promise<void>
}
export function Evidence({ run, initial, close, switchPanel, save }: Props) {
  const { lane, stage, rule } = initial
  const [tab, setTab] = useState(initial.tab)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const s = run.stages[lane][stage]
  const f = s.findings.find((v) => v.rule === rule)
  const current = f && judged(f)
  const [draft, setDraft] = useState<Judgment>({
    status: current?.status ?? 'review',
    sentence: current?.sentence ?? 0,
    reason: f?.review?.reason ?? '',
  })
  const original = rule === 'R-01'
  const allowed: Status[] = original
    ? ['same', 'changed', 'missing', 'review']
    : ['added', 'ignored', 'review']
  const events = eventsFor(run)
  const idx = events.findIndex(
    (p) => p.stage === stage && (p.lane === lane || stage === 0) && p.rule === rule,
  )
  const next = events[(idx + 1) % events.length]
  const prev = source(run, initial)
  const prior = prev
    ? run.stages[lane][prev.stage].lines[prev.sentence - 1]
    : original
      ? run.brief
      : ''
  const actual = current?.sentence ? s.lines[current.sentence - 1] : ''
  const changed = current?.status === 'changed' || current?.status === 'missing'
  const diff = difference(prior, actual)
  const related = events.find(
    (p) => p.rule === rule && p.stage < stage && (p.lane === lane || p.stage === 0),
  )
  const commit = async (review: Judgment | null) => {
    setBusy(true)
    setError('')
    try {
      await save({ lane, stage, rule, review, revision: run.revision })
      setEditing(false)
      setSaved(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const clickTab = (selected: Panel['tab']) => {
    setTab(selected)
    setEditing(false)
  }
  return (
    <Dialog name={'Eksperimen ' + lane + ' · ' + roles[stage]} close={close} drawer>
      <div className="drawer-tabs">
        <button aria-pressed={tab === 'detail'} disabled={!f} onClick={() => clickTab('detail')}>
          <FileSearch />
          Bukti kalimat
        </button>
        <button aria-pressed={tab === 'input'} onClick={() => clickTab('input')}>
          <MessageSquareText />
          Input agent
        </button>
      </div>
      {tab === 'input' ? (
        <div className="dialog-body">
          <h3>
            {stage === 0
              ? 'Brief asli untuk kedua jalur'
              : lane === 'A'
                ? 'Hanya hasil tahap sebelumnya'
                : 'Hasil tahap sebelumnya dan brief asli'}
          </h3>
          <p className="secondary">
            {run.mode === 'demo'
              ? 'Simulasi konteks untuk contoh ini. Tidak ada permintaan ke model.'
              : 'Pesan yang dikirim ke ' + run.model + '.'}
          </p>
          <div className="input-box">
            <strong>Instruksi peran</strong>
            <pre>{s.input.system}</pre>
          </div>
          <div className="input-box">
            <strong>Pesan pengguna</strong>
            <pre>{s.input.user}</pre>
          </div>
          <button
            className="btn"
            onClick={() =>
              switchPanel({
                ...initial,
                lane: lane === 'A' ? 'B' : 'A',
                rule: 'R-01',
                tab: 'input',
              })
            }
            disabled={!run.stages[lane === 'A' ? 'B' : 'A'][stage].input.user}
          >
            Lihat input eksperimen {lane === 'A' ? 'B' : 'A'} <ArrowRight />
          </button>
        </div>
      ) : (
        f &&
        current && (
          <>
            <div className="dialog-body" key={rule}>
              {s.findings.length > 1 && (
                <div className="rule-tabs">
                  {s.findings.map((item) => (
                    <button
                      key={item.rule}
                      aria-pressed={item.rule === rule}
                      onClick={() => switchPanel({ ...initial, rule: item.rule, tab: 'detail' })}
                    >
                      {item.rule} · {labels[judged(item).status]}
                    </button>
                  ))}
                </div>
              )}
              <div className="row">
                <Badge status={current.status} />
                <span className="tag">{rule}</span>
                {f.review && <span className="secondary">Koreksi reviewer</span>}
              </div>
              <p className="reason">{current.reason}</p>
              {related && (
                <button
                  className="origin"
                  onClick={() => switchPanel({ ...related, tab: 'detail' })}
                >
                  <BookOpen size={15} />
                  Temuan pertama untuk {rule} di {roles[related.stage]} <ArrowRight size={14} />
                </button>
              )}
              <Quote name="Brief asli" lines={[run.brief]} number={1}>
                {!prev && original && changed
                  ? highlight(run.brief, diff.old, 'removed')
                  : run.brief}
              </Quote>
              {prev ? (
                <Quote
                  name={roles[prev.stage]}
                  lines={run.stages[lane][prev.stage].lines}
                  number={prev.sentence}
                >
                  {changed ? highlight(prior, diff.old, 'removed') : prior}
                </Quote>
              ) : (
                stage > 0 && (
                  <Quote
                    name={roles[stage - 1]}
                    lines={run.stages[lane][stage - 1].lines}
                    number={0}
                  />
                )
              )}
              {prev && prev.stage !== stage - 1 && (
                <Quote
                  name={roles[stage - 1]}
                  lines={run.stages[lane][stage - 1].lines}
                  number={0}
                />
              )}
              <Quote name={roles[stage]} lines={s.lines} number={current.sentence}>
                {current.status === 'changed' || current.status === 'added'
                  ? highlight(actual, diff.fresh, 'inserted')
                  : actual}
              </Quote>
              {current.status === 'missing' && (
                <p className="notice">
                  Tidak ditemukan kalimat untuk R-01. Periksa seluruh hasil di atas.
                </p>
              )}
              {f.review && (
                <details className="audit">
                  <summary>Penilaian awal · {labels[f.status]}</summary>
                  <p>{f.reason}</p>
                </details>
              )}
              {run.state !== 'running' && (
                <div className="review">
                  {!editing ? (
                    <div className="row">
                      <button
                        className="text-btn"
                        onClick={() => {
                          setDraft({ ...judged(f), reason: f.review?.reason ?? '' })
                          setSaved(false)
                          setEditing(true)
                        }}
                      >
                        <SquarePen size={15} />
                        Koreksi status
                      </button>
                      {saved && (
                        <span role="status" className="saved">
                          <Check size={15} />
                          Tersimpan
                        </span>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={(ev) => {
                        ev.preventDefault()
                        void commit({ ...draft, reason: draft.reason.trim() })
                      }}
                    >
                      <h3>Koreksi reviewer</h3>
                      {stage === 0 && (
                        <p className="secondary">Koreksi PM berlaku pada kedua jalur.</p>
                      )}
                      <label>
                        Status
                        <select
                          value={draft.status}
                          onChange={(e) => {
                            const status = e.target.value as Status
                            setDraft({
                              ...draft,
                              status,
                              sentence: status === 'missing' ? 0 : draft.sentence || 1,
                            })
                          }}
                        >
                          {allowed.map((st) => (
                            <option value={st} key={st}>
                              {labels[st]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {draft.status !== 'missing' && (
                        <label>
                          Bukti
                          <select
                            value={draft.sentence}
                            onChange={(e) => setDraft({ ...draft, sentence: +e.target.value })}
                          >
                            {['review', 'ignored'].includes(draft.status) && (
                              <option value="0">Tidak ada kutipan</option>
                            )}
                            {s.lines.map((_, i) => (
                              <option value={i + 1} key={i}>
                                Kalimat {i + 1}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label>
                        Alasan
                        <textarea
                          maxLength={500}
                          rows={3}
                          value={draft.reason}
                          required
                          onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
                        />
                      </label>
                      <div className="row">
                        <button
                          type="submit"
                          className="btn primary"
                          disabled={busy || !draft.reason.trim()}
                        >
                          Simpan koreksi
                        </button>
                        <button className="btn" type="button" onClick={() => setEditing(false)}>
                          Batal
                        </button>
                      </div>
                      {f.review && (
                        <button
                          type="button"
                          className="text-btn revert"
                          disabled={busy}
                          onClick={() => commit(null)}
                        >
                          <RotateCcw size={15} />
                          Pulihkan penilaian awal
                        </button>
                      )}
                    </form>
                  )}
                  {error && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                </div>
              )}
            </div>
            {next && !editing && (
              <div className="between drawer-foot">
                <span className="secondary">
                  {idx >= 0
                    ? 'Temuan ' + (idx + 1) + ' dari ' + events.length
                    : events.length + ' temuan'}
                </span>
                <button
                  className="btn primary"
                  onClick={() =>
                    idx === events.length - 1 ? close() : switchPanel({ ...next, tab: 'detail' })
                  }
                >
                  {idx === events.length - 1 ? 'Selesai' : 'Temuan berikutnya'}
                  <ArrowRight />
                </button>
              </div>
            )}
          </>
        )
      )}
    </Dialog>
  )
}
