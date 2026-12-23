import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CirclePlus,
  Columns2,
  ChartColumn,
  CodeXml,
  FileText,
  GitCompareArrows,
  Layers2,
  ListFilter,
  LoaderCircle,
  MessageSquareText,
  ShieldCheck,
  SquarePen,
  TriangleAlert,
  UserRound,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  contextNames,
  difference,
  eventsFor,
  judged,
  labels,
  lanes,
  roles,
  trace,
} from './domain.ts'
import type { Lane, Place, Run, Stage, Status } from './domain.ts'

type Open = (p: Place, tab?: 'input' | 'detail') => void
const statusIcons = {
  same: CircleCheck,
  changed: GitCompareArrows,
  added: CirclePlus,
  missing: CircleMinus,
  review: TriangleAlert,
  ignored: X,
}
const roleIcons = [UserRound, Layers2, CodeXml, ShieldCheck]

export function Badge({ status, more = false }: { status: Status; more?: boolean }) {
  const Icon = statusIcons[status]
  return (
    <span className={'badge ' + status}>
      <Icon size={14} strokeWidth={2.15} />
      {labels[status]}
      {more && <ArrowUpRight size={13} />}
    </span>
  )
}

function Diagram() {
  return (
    <svg className="diagram" viewBox="0 0 370 110" aria-hidden="true" fill="none">
      <defs>
        <pattern id="paper" x="0" y="1" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".95" fill="currentColor" opacity=".24" />
        </pattern>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".29" stopColor="white" />
        </linearGradient>
        <mask id="dots">
          <rect width="370" height="110" fill="url(#fade)" />
        </mask>
        <linearGradient id="lead">
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset=".8" stopColor="currentColor" />
        </linearGradient>
      </defs>
      <rect width="370" height="110" fill="url(#paper)" mask="url(#dots)" />
      <path d="M0 55H91" stroke="url(#lead)" strokeWidth="2.4" />
      {[0, 1].map((i) => (
        <g
          key={i}
          color={i ? 'var(--laneB)' : 'var(--laneA)'}
          transform={i ? 'translate(0 110) scale(1 -1)' : undefined}
        >
          <path d="M87 55H110C143 55 140 29 172 29H292" stroke="currentColor" strokeWidth="2.3" />
          <path
            d="M292 29H365"
            stroke="currentColor"
            strokeDasharray="3 6"
            strokeWidth="2"
            opacity=".5"
          />
          {[172, 232, 292].map((x) => (
            <g key={x}>
              <circle cx={x} cy="29" r="11" fill="currentColor" opacity=".1" />
              <circle
                cx={x}
                cy="29"
                r="5.6"
                stroke="currentColor"
                strokeWidth="2.4"
                fill="var(--paper)"
              />
            </g>
          ))}
        </g>
      ))}
      <circle cx="87" cy="55" r="14" fill="currentColor" opacity=".12" />
      <circle cx="87" cy="55" r="7" fill="var(--paper)" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="87" cy="55" r="3" fill="currentColor" />
      {lanes.map((lane, i) => (
        <g key={lane} className={'svg-' + lane} transform={'translate(328 ' + (i ? 81 : 29) + ')'}>
          <rect x="-12" y="-12" width="24" height="24" rx="7" fill="currentColor" />
          <text fontSize="13" textAnchor="middle" y="4.6" fill="white" fontWeight="800">
            {lane}
          </text>
        </g>
      ))}
    </svg>
  )
}

export function Brief({ text }: { text: string }) {
  const parts = text.split(/(otomatis)/i)
  return (
    <div className="brief">
      <div className="brief-icon">
        <FileText size={23} />
      </div>
      <div className="brief-text">
        <div className="row">
          <strong>Brief asli</strong>
          <span className="tag">R-01</span>
        </div>
        <p>{parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</p>
      </div>
      <Diagram />
    </div>
  )
}

function LaneLabel({ lane }: { lane: Lane }) {
  return (
    <div className="lane-label">
      <span className={'tile ' + lane}>{lane}</span>
      <div>
        <h3>Eksperimen {lane}</h3>
        <div className="secondary">{contextNames[lane]}</div>
      </div>
    </div>
  )
}
function ColumnHeads({ run }: { run: Run }) {
  return (
    <div className="matrix-row heads">
      <div className="rail">
        <span>Tahap agent</span>
      </div>
      {lanes.map((lane) => {
        const count = trace(run, lane).events.length
        return (
          <div className="head" key={lane}>
            <LaneLabel lane={lane} />
            <span className={'count ' + (count ? '' : 'clean')}>{count} temuan</span>
          </div>
        )
      })}
    </div>
  )
}
function Cell({
  stage,
  lane,
  index,
  open,
  run,
}: {
  stage: Stage
  lane: Lane
  index: number
  open: Open
  run: Run
}) {
  const p = { lane, stage: index, rule: 'R-01' }
  const text = roles[index] + ' ' + lane
  const first = stage.findings[0] && judged(stage.findings[0])
  const previous = index ? run.stages[lane][index - 1].lines : [run.brief]
  const oldIndex =
    index && run.stages[lane][index - 1].findings[0]
      ? judged(run.stages[lane][index - 1].findings[0]).sentence
      : 1
  const diff =
    first?.status === 'changed' && first.sentence
      ? difference(previous[oldIndex - 1] ?? '', stage.lines[first.sentence - 1])
      : null
  const lost = diff?.old.length === 1 && diff.fresh.length === 0 ? diff.old[0].word : null

  return (
    <section className="cell" aria-label={text}>
      <div className="mobile-lane">
        <LaneLabel lane={lane} />
      </div>
      {stage.state === 'done' ? (
        <>
          <div className="between cell-bar">
            <div className="badges">
              {stage.findings.map((f) => (
                <button
                  key={f.rule}
                  aria-label={labels[judged(f).status] + ' ' + text + ' ' + f.rule}
                  title={'Lihat bukti ' + f.rule}
                  className="badge-btn"
                  onClick={() => open({ ...p, rule: f.rule })}
                >
                  <Badge status={judged(f).status} />
                  {f.review && <SquarePen size={13} />}
                </button>
              ))}
            </div>
            <button
              className="input-link"
              onClick={() => open(p, 'input')}
              aria-label={'Lihat input ' + text}
            >
              <MessageSquareText size={14} />
              Lihat input
            </button>
          </div>
          {stage.lines.map((line, i) => {
            const ref = stage.findings.find((f) => judged(f).sentence === i + 1)
            const at = lost && i + 1 === first?.sentence ? diff!.old[0].at : -1
            const extra = ref && judged(ref).status === 'added'
            return (
              <button
                className="output"
                key={i}
                onClick={() => open({ ...p, rule: ref?.rule ?? p.rule })}
                title="Buka bukti kalimat"
              >
                {at >= 0 ? (
                  <>
                    {line.slice(0, at)}
                    <del aria-label={'Dihapus dari tahap sebelumnya: ' + lost}>{lost}</del>{' '}
                    {line.slice(at)}
                  </>
                ) : extra ? (
                  line
                    .split(
                      /(\d+(?:[.,]\d+)?(?:\s+(?:menit|jam|detik|hari|minggu|bulan|tahun)|%)?)/gi,
                    )
                    .map((t, j) => (j % 2 ? <ins key={j}>{t}</ins> : t))
                ) : (
                  line
                )}
              </button>
            )
          })}
        </>
      ) : (
        <div className={'stage-state ' + stage.state}>
          {stage.state === 'running' ? (
            <LoaderCircle className="spin" />
          ) : stage.state === 'failed' ? (
            <TriangleAlert />
          ) : (
            <CircleDashed />
          )}
          {stage.error ||
            (
              {
                pending: 'Menunggu tahap sebelumnya',
                running: 'Memproses hasil…',
                skipped: 'Dilewati karena tahap sebelumnya gagal',
              } as Record<string, string>
            )[stage.state]}
          {stage.input.user && (
            <button className="text-btn" onClick={() => open(p, 'input')}>
              Lihat input
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function Summary({ run, open }: { run: Run; open: Open }) {
  return (
    <div className="summary">
      {lanes.map((lane) => {
        const stats = trace(run, lane),
          first = stats.events[0],
          complete = run.stages[lane].every((s) => s.state === 'done')
        return (
          <section key={lane}>
            <LaneLabel lane={lane} />
            <dl>
              <div>
                <dt>Penyimpangan pertama</dt>
                <dd>
                  {first ? roles[first.stage] : complete ? 'Tidak ditemukan' : 'Belum lengkap'}
                </dd>
              </div>
              <div>
                <dt>Aturan baru yang unik</dt>
                <dd>{stats.added}</dd>
              </div>
              <div>
                <dt>Perlu ditinjau</dt>
                <dd>{stats.uncertain}</dd>
              </div>
              <div>
                <dt>Aturan asli yang diuji sesuai brief</dt>
                <dd>
                  {!stats.qa || stats.qa === 'review'
                    ? 'Belum dinilai'
                    : stats.qa === 'same'
                      ? '1 dari 1'
                      : '0 dari 1'}
                </dd>
              </div>
            </dl>
            <h3>Temuan</h3>
            {stats.events.map((p) => {
              const f = run.stages[lane][p.stage].findings.find((x) => x.rule === p.rule)!
              return (
                <button className="summary-link" key={p.stage + p.rule} onClick={() => open(p)}>
                  <Badge status={judged(f).status} />
                  {roles[p.stage]} · {p.rule}
                  <ArrowUpRight size={16} />
                </button>
              )
            })}
            {!stats.events.length && (
              <p className="secondary">
                {complete ? 'Tidak ada penyimpangan yang teridentifikasi.' : 'Belum ada temuan.'}
              </p>
            )}
          </section>
        )
      })}
      <p className="secondary">
        Setiap perubahan dihitung saat pertama kali muncul. Aturan yang diteruskan tidak dihitung
        lagi. Satu pasangan eksperimen belum cukup untuk menyimpulkan strategi mana yang lebih baik.
      </p>
    </div>
  )
}

export function Compare({ run, open }: { run: Run; open: Open }) {
  const [summary, setSummary] = useState(false)
  const [filter, setFilter] = useState(false)
  const events = eventsFor(run)
  const visible = roles.map((_, i) => i).filter((i) => !filter || events.some((e) => e.stage === i))
  return (
    <>
      <div className="between tools">
        <div className="segments">
          <button aria-pressed={!summary} onClick={() => setSummary(false)}>
            <Columns2 />
            Alur agent
          </button>
          <button aria-pressed={summary} onClick={() => setSummary(true)}>
            <ChartColumn />
            Ringkasan
          </button>
        </div>
        {!summary && (
          <div className="row actions">
            <button
              className={'filter ' + (filter ? 'active' : '')}
              aria-pressed={filter}
              onClick={() => setFilter(!filter)}
            >
              {filter ? <Check /> : <ListFilter />}Hanya temuan
            </button>
            {events.length > 0 && (
              <button className="text-btn findings-link" onClick={() => open(events[0])}>
                Lihat {events.length} temuan <ArrowRight size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      {summary ? (
        <Summary run={run} open={open} />
      ) : (
        <div className="matrix">
          <ColumnHeads run={run} />
          {visible.map((index) => {
            const Icon = roleIcons[index]
            return (
              <div key={index} className="matrix-row stage">
                <div className="rail">
                  <div className="role-icon">
                    <Icon size={19} />
                  </div>
                  <div className="role">
                    <h3>{roles[index]}</h3>
                    <span>Tahap 0{index + 1}</span>
                  </div>
                </div>
                {lanes.map((lane) => (
                  <Cell
                    key={lane}
                    stage={run.stages[lane][index]}
                    {...{ index, lane, open, run }}
                  />
                ))}
              </div>
            )
          })}
          {!visible.length && (
            <p className="empty">
              Belum ada temuan.{' '}
              <button className="text-btn" onClick={() => setFilter(false)}>
                Tampilkan semua tahap
              </button>
            </p>
          )}
        </div>
      )}
    </>
  )
}
