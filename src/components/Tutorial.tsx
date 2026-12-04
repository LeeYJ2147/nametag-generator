// How-to popup: for each step a short "video" (a cursor working on a simplified screen) that plays once,
// with its sentences lighting up as the cursor does each thing. A story-style bar fills while it plays;
// when it ends the next button pops. Slides glide sideways and can be dragged.
// The motion is plain Web Animations on divs, so it works offline and needs no video files.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Printer, RotateCcw, Wand2, X } from 'lucide-react'
import { s } from '../i18n'
import { smoothly } from '../lib/transition'
import { useStore } from '../store/useStore'
import { Button, IconButton, cx } from './ui'
import { goStep } from '../App'

const DUR = 7000 // ms, one step's animation
const people = () => s.data.sampleRows.slice(1).map((r) => ({ org: r[0], name: r[1], title: r[2] }))

// ---- clock -------------------------------------------------------------------------------
// Every animated piece of a scene reads the same clock: playing from the start, or holding its first or last frame.

interface Clock {
  play: boolean
  /** when not playing, show the finished frame (true) or the first frame (false) */
  done: boolean
  /** changes to restart */
  run: number
}
const ClockCtx = createContext<Clock>({ play: false, done: true, run: 0 })

function Anim({ kf, className, style, children }: { kf: Keyframe[]; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const { play, done, run } = useContext(ClockCtx)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el?.animate) return
    const a = el.animate(kf, { duration: DUR, fill: 'both' })
    if (!play) {
      a.currentTime = done ? DUR : 0
      a.pause()
    }
    return () => a.cancel()
    // keyframes are fixed for the life of a scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, done, run])
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  )
}

// times are fractions of DUR (0..1); the last frame is the finished state
/** hidden until t, then fades in */
const appear = (t: number): Keyframe[] => [
  { offset: 0, opacity: 0, transform: 'translateY(4px)' },
  { offset: t, opacity: 0, transform: 'translateY(4px)', easing: 'ease-out' },
  { offset: Math.min(t + 0.05, 1), opacity: 1, transform: 'none' },
  { offset: 1, opacity: 1, transform: 'none' },
]
/** shown until t, then fades out */
const vanish = (t: number): Keyframe[] => [
  { offset: 0, opacity: 1 },
  { offset: t, opacity: 1 },
  { offset: t + 0.04, opacity: 0 },
  { offset: 1, opacity: 0 },
]
/** shown from t until u */
const between = (t: number, u: number): Keyframe[] => [
  { offset: 0, opacity: 0 },
  { offset: t, opacity: 0 },
  { offset: t + 0.04, opacity: 1 },
  { offset: u, opacity: 1 },
  { offset: Math.min(u + 0.04, 1), opacity: 0 },
  { offset: 1, opacity: 0 },
]
const ease = 'cubic-bezier(.45,0,.2,1)'

type Way = [t: number, x: number, y: number, click?: boolean]

/** mouse pointer following waypoints (x, y in % of the stage); `click` presses at that point */
function Cursor({ path }: { path: Way[] }) {
  const kf: Keyframe[] = []
  const at = (offset: number, x: number, y: number, scale = 1) => kf.push({ offset, left: `${x}%`, top: `${y}%`, transform: `scale(${scale})`, easing: ease })
  if (path[0][0] > 0) at(0, path[0][1], path[0][2])
  for (const [t, x, y, click] of path) {
    at(t, x, y)
    if (click) {
      at(t + 0.02, x, y, 0.8)
      at(t + 0.045, x, y)
    }
  }
  const last = path[path.length - 1]
  if (kf[kf.length - 1].offset! < 1) at(1, last[1], last[2])
  return (
    <>
      {path
        .filter((w) => w[3])
        .map(([t, x, y]) => (
          <Ripple key={t} t={t} x={x} y={y} />
        ))}
      <Anim kf={[{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1 }]} className="pointer-events-none absolute inset-0 z-20">
        <Anim kf={kf} className="absolute origin-top-left">
          <svg width="20" height="20" viewBox="0 0 20 20" className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
            <path d="M3 2 L3 16 L7 12.4 L9.6 18 L12 17 L9.5 11.5 L14.5 11.5 Z" fill="#191f28" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </Anim>
      </Anim>
    </>
  )
}

function Ripple({ t, x, y }: { t: number; x: number; y: number }) {
  return (
    <Anim
      kf={[
        { offset: 0, opacity: 0, transform: 'scale(.3)' },
        { offset: t + 0.015, opacity: 0, transform: 'scale(.3)' },
        { offset: t + 0.025, opacity: 1, transform: 'scale(.3)', easing: 'ease-out' },
        { offset: Math.min(t + 0.13, 1), opacity: 0, transform: 'scale(1.5)' },
        { offset: 1, opacity: 0, transform: 'scale(1.5)' },
      ]}
      className="pointer-events-none absolute z-10 -mt-4 -ml-4 h-8 w-8 rounded-full bg-accent/30"
      style={{ left: `${x}%`, top: `${y}%` }}
    />
  )
}

const box = (x: number, y: number, w: number, h?: number): CSSProperties => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, ...(h !== undefined && { height: `${h}%` }) })

/** a white panel standing in for a part of the real screen */
function Panel({ x, y, w, h, children, className }: { x: number; y: number; w: number; h: number; children?: ReactNode; className?: string }) {
  return (
    <div className={cx('absolute rounded-xl bg-surface shadow-[0_1px_4px_rgba(0,0,0,0.06)]', className)} style={box(x, y, w, h)}>
      {children}
    </div>
  )
}

function MiniTag({ org, name, title, className }: { org: string; name: string; title: string; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center leading-tight', className)}>
      <span className="text-[8px] text-paper-muted">{org}</span>
      <span className="my-0.5 text-[15px] font-bold whitespace-nowrap text-paper-ink">{name}</span>
      <span className="text-[8px] text-paper-sub">{title}</span>
    </div>
  )
}

/** a choice box; `on`/`off` say when it becomes or stops being the selected one */
function Choice({ label, on, off, className, soft }: { label: string; on?: number; off?: number; className?: string; soft?: boolean }) {
  const ring = cx('absolute inset-0 rounded-lg ring-2 ring-accent', soft && 'bg-accent-soft')
  return (
    <div className={cx('relative flex items-center rounded-lg bg-panel text-[11px] font-medium text-sub', className)}>
      {off !== undefined && <Anim kf={vanish(off)} className={ring} />}
      {on !== undefined && <Anim kf={appear(on)} className={ring} />}
      <span className="relative">{label}</span>
    </div>
  )
}

// ---- scenes ------------------------------------------------------------------------------
// Each scene: its drawing, and when each of its sentences starts (same order as s.tutorial.slides[i].lines).

function SceneData() {
  const head = s.data.sampleRows[0].slice(0, 3)
  const rows = people().slice(0, 4)
  const typo = rows[1].title.slice(0, -1) + (rows[1].title.endsWith('관') ? '곤' : 'r') // a typo to fix
  return (
    <>
      <Panel x={12} y={12} w={76} h={76}>
        <Anim kf={vanish(0.38)} className="absolute inset-[7%] flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong text-[12px] text-sub">
          <FileSpreadsheet size={22} className="text-muted" />
          {s.data.drop}
        </Anim>
        <div className="absolute inset-[7%] text-[11px]">
          <Anim kf={appear(0.41)} className="grid grid-cols-3 border-b border-line pb-1.5 font-semibold text-muted">
            {head.map((h) => (
              <span key={h}>{h}</span>
            ))}
          </Anim>
          {rows.map((r, i) => (
            <Anim key={r.name} kf={appear(0.44 + i * 0.035)} className="grid grid-cols-3 border-b border-line py-1.5 text-ink">
              <span className="truncate pr-1">{r.org}</span>
              <span>{r.name}</span>
              <span className="relative">
                {i === 1 ? (
                  <>
                    <Anim kf={vanish(0.76)} className="absolute inset-y-0 left-0 text-danger">
                      {typo}
                    </Anim>
                    <Anim kf={appear(0.77)}>{r.title}</Anim>
                    <Anim kf={between(0.71, 0.9)} className="absolute -inset-x-1.5 -inset-y-1 rounded border-2 border-accent" />
                  </>
                ) : (
                  r.title
                )}
              </span>
            </Anim>
          ))}
        </div>
      </Panel>
      {/* the file being dragged in, moving with the pointer */}
      <Anim
        kf={[
          { offset: 0, left: '80%', top: '6%', opacity: 0, transform: 'scale(1)' },
          { offset: 0.06, left: '80%', top: '6%', opacity: 1, transform: 'scale(1)', easing: ease },
          { offset: 0.12, left: '80%', top: '6%', opacity: 1, transform: 'scale(1.05)', easing: ease },
          { offset: 0.33, left: '46%', top: '46%', opacity: 1, transform: 'scale(1.05)' },
          { offset: 0.37, left: '46%', top: '46%', opacity: 0, transform: 'scale(.7)' },
          { offset: 1, left: '46%', top: '46%', opacity: 0, transform: 'scale(.7)' },
        ]}
        className="absolute z-10 flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shadow-[0_4px_14px_rgba(0,0,0,0.14)]"
      >
        <FileSpreadsheet size={15} className="text-ok" /> {s.tutorial.fileList}
      </Anim>
      <Cursor
        path={[
          [0, 92, 22],
          [0.09, 86, 12],
          [0.12, 86, 12],
          [0.33, 52, 52],
          [0.4, 54, 56],
          [0.62, 66, 37],
          [0.68, 66, 37, true],
          [0.92, 76, 80],
        ]}
      />
    </>
  )
}

function SceneSpec() {
  const sizes = ['90×60', '100×70', '86×54']
  const p = people()[0]
  return (
    <>
      <Panel x={5} y={9} w={42} h={82} className="p-[4%]">
        <p className="mb-2 text-[11px] font-semibold">{s.spec.size}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {sizes.map((z, i) => (
            <Choice key={z} label={z} className="h-11 justify-center" off={i === 0 ? 0.23 : undefined} on={i === 1 ? 0.23 : undefined} />
          ))}
        </div>
        <p className="mt-4 mb-2 text-[11px] font-semibold">{s.spec.faces}</p>
        <Choice label={s.spec.conn.single} className="mb-1.5 h-9 px-3" off={0.52} />
        <Choice label={s.spec.conn['fold-long']} className="mb-1.5 h-9 px-3" on={0.52} />
      </Panel>
      {/* the tag: grows to the new size, then gets its folded-over back */}
      <Anim
        kf={[
          { offset: 0, top: '33%', width: '30%' },
          { offset: 0.24, top: '33%', width: '30%', easing: ease },
          { offset: 0.32, top: '31%', width: '33%' },
          { offset: 0.54, top: '31%', width: '33%', easing: ease },
          { offset: 0.62, top: '12%', width: '33%' },
          { offset: 1, top: '12%', width: '33%' },
        ]}
        className="absolute left-[58%]"
      >
        <Anim
          kf={[{ offset: 0, aspectRatio: '90 / 60' }, { offset: 0.24, aspectRatio: '90 / 60', easing: ease }, { offset: 0.32, aspectRatio: '100 / 70' }, { offset: 1, aspectRatio: '100 / 70' }]}
          className="relative bg-paper shadow-[0_4px_14px_rgba(0,0,0,0.10)]"
        >
          <MiniTag {...p} className="absolute inset-0" />
        </Anim>
        <Anim kf={appear(0.6)} className="relative aspect-[100/70] border-t-2 border-dashed border-accent bg-paper shadow-[0_4px_14px_rgba(0,0,0,0.10)]">
          <MiniTag {...p} className="absolute inset-0 rotate-180 opacity-40" />
        </Anim>
      </Anim>
      <Cursor
        path={[
          [0, 70, 90],
          [0.17, 26, 25],
          [0.2, 26, 25, true],
          [0.46, 20, 60],
          [0.49, 20, 60, true],
          [0.8, 48, 90],
        ]}
      />
    </>
  )
}

function SceneDesign() {
  const [a, b] = people()
  return (
    <>
      <Panel x={4} y={8} w={27} h={84} className="p-[3%]">
        <div className="flex items-center gap-1.5 rounded-lg bg-panel px-2 py-2.5 text-[10px] font-semibold whitespace-nowrap">
          <Wand2 size={13} className="shrink-0 text-accent" />
          {s.design.quickLayout}
        </div>
        {[70, 55, 62].map((w) => (
          <div key={w} className="mt-2.5 h-2 rounded bg-panel" style={{ width: `${w}%` }} />
        ))}
      </Panel>
      {/* person switcher above the canvas */}
      <div className="absolute top-[7%] left-[52%] flex h-7 w-[28%] items-center justify-between rounded-lg bg-surface px-2 text-[11px] text-sub shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
        <ChevronLeft size={13} />
        <span className="relative tabular-nums">
          <Anim kf={vanish(0.66)}>1 / 8</Anim>
          <Anim kf={appear(0.66)} className="absolute inset-0">
            2 / 8
          </Anim>
        </span>
        <ChevronRight size={13} />
      </div>
      <div className="absolute top-[24%] left-[42%] aspect-[90/60] w-[48%] bg-paper shadow-[0_4px_14px_rgba(0,0,0,0.10)]">
        {/* everything placed by the button, then dragged a little lower */}
        <Anim
          kf={[
            { offset: 0, transform: 'translateY(0)' },
            { offset: 0.38, transform: 'translateY(0)', easing: ease },
            { offset: 0.5, transform: 'translateY(14px)' },
            { offset: 1, transform: 'translateY(14px)' },
          ]}
          className="absolute inset-0"
        >
          <Anim kf={between(0.22, 0.66)} className="absolute inset-0">
            <MiniTag {...a} className="h-full scale-125" />
          </Anim>
          <Anim kf={appear(0.67)} className="absolute inset-0">
            <MiniTag {...b} className="h-full scale-125" />
          </Anim>
          {/* selection outline on the name, as in the editor */}
          <Anim kf={between(0.34, 0.56)} className="absolute top-[37%] left-[30%] h-[28%] w-[40%] border border-accent" />
        </Anim>
      </div>
      <Cursor
        path={[
          [0, 40, 92],
          [0.14, 15, 14.5],
          [0.18, 15, 14.5, true],
          [0.34, 66, 50],
          [0.37, 66, 50, true],
          [0.5, 66, 54],
          [0.6, 78, 11],
          [0.64, 78, 11, true],
          [0.9, 84, 62],
        ]}
      />
    </>
  )
}

function SceneLayout() {
  const ps = people()
  const tick = 'absolute h-1.5 w-1.5 border-[#595959]'
  return (
    <>
      <Panel x={5} y={9} w={38} h={82} className="p-[4%]">
        <p className="mb-2 text-[11px] font-semibold">{s.layout.countLabel}</p>
        <Choice label={s.layout.optionCount(4)} className="mb-1.5 h-10 px-3" off={0.28} soft />
        <Choice label={s.layout.optionCount(8)} className="mb-1.5 h-10 px-3" on={0.28} soft />
      </Panel>
      <div className="absolute top-[8%] left-[56%] aspect-[210/297] h-[84%] bg-paper shadow-[0_4px_14px_rgba(0,0,0,0.10)]">
        <Anim kf={vanish(0.3)} className="absolute inset-[6%] grid grid-cols-2 content-center gap-[6%]">
          {ps.slice(0, 4).map((p) => (
            <div key={p.name} className="aspect-[90/60] outline outline-1 outline-[#e3e6ea]">
              <MiniTag {...p} className="h-full origin-center scale-[.7]" />
            </div>
          ))}
        </Anim>
        <div className="absolute inset-[7%] grid grid-cols-2 content-center gap-[5%]">
          {ps.map((p, i) => (
            <Anim key={p.name} kf={appear(0.32 + i * 0.02)} className="relative aspect-[90/60] outline outline-1 outline-[#e3e6ea]">
              <MiniTag {...p} className="h-full origin-center scale-[.6]" />
              {/* corner cut marks */}
              <Anim kf={appear(0.66)} className="absolute inset-0">
                <span className={cx(tick, '-top-1 -left-1 border-t border-l')} />
                <span className={cx(tick, '-top-1 -right-1 border-t border-r')} />
                <span className={cx(tick, '-bottom-1 -left-1 border-b border-l')} />
                <span className={cx(tick, '-right-1 -bottom-1 border-r border-b')} />
              </Anim>
            </Anim>
          ))}
        </div>
      </div>
      <Cursor
        path={[
          [0, 40, 92],
          [0.22, 22, 38],
          [0.26, 22, 38, true],
          [0.58, 46, 80],
          [0.68, 52, 88],
        ]}
      />
    </>
  )
}

function SceneOutput() {
  return (
    <>
      <Panel x={22} y={16} w={56} h={68} className="flex flex-col items-center justify-center gap-1">
        <p className="text-[15px] font-bold">{s.layout.summary(8, 2, false)}</p>
        <p className="text-[11px] text-sub">A4 · {s.layout.perPage(4)}</p>
        <div className="mt-4 flex h-9 w-[46%] items-center justify-center rounded-lg bg-accent text-[12px] font-semibold text-white">{s.output.pdf}</div>
      </Panel>
      {/* download icon in the corner, like a browser's downloads button */}
      <Anim kf={appear(0.3)} className="absolute top-[5%] right-[4%]">
        <Anim
          kf={[
            { offset: 0, transform: 'scale(1)' },
            { offset: 0.49, transform: 'scale(1)', easing: 'ease-out' },
            { offset: 0.52, transform: 'scale(1.28)', easing: 'ease-in-out' },
            { offset: 0.56, transform: 'scale(.94)' },
            { offset: 0.59, transform: 'scale(1)' },
            { offset: 1, transform: 'scale(1)' },
          ]}
          className="relative flex h-9 w-9 items-center justify-center rounded-full bg-surface text-sub shadow-[0_4px_14px_rgba(0,0,0,0.14)]"
        >
          <Download size={16} />
          <Anim kf={appear(0.5)} className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-accent text-white">
            <Check size={9} strokeWidth={3} />
          </Anim>
        </Anim>
      </Anim>
      {/* the file pops out of the button and swooshes into the download icon */}
      <Anim
        kf={[
          { offset: 0, left: '50%', top: '58%', opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' },
          { offset: 0.31, left: '50%', top: '58%', opacity: 0, transform: 'translate(-50%,-50%) scale(.2)', easing: 'cubic-bezier(.2,.9,.3,1.4)' },
          { offset: 0.36, left: '50%', top: '44%', opacity: 1, transform: 'translate(-50%,-50%) scale(1.1)', easing: 'ease-in' },
          { offset: 0.42, left: '70%', top: '16%', opacity: 1, transform: 'translate(-50%,-50%) scale(.8) rotate(8deg)', easing: 'ease-in' },
          { offset: 0.48, left: '93%', top: '10%', opacity: 1, transform: 'translate(-50%,-50%) scale(.3) rotate(14deg)' },
          { offset: 0.5, left: '93%', top: '10%', opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' },
          { offset: 1, left: '93%', top: '10%', opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' },
        ]}
        className="absolute z-10 flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shadow-[0_6px_18px_rgba(0,0,0,0.18)]"
      >
        <FileText size={15} className="text-danger" /> {s.tutorial.filePdf}
      </Anim>
      {/* what landed in downloads */}
      <Anim kf={appear(0.53)} className="absolute top-[18%] right-[4%] flex items-center gap-2 rounded-lg bg-surface px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-[0_4px_14px_rgba(0,0,0,0.14)]">
        <FileText size={15} className="text-danger" />
        <span className="font-medium text-ink">{s.tutorial.filePdf}</span>
        <span className="text-ok">{s.tutorial.downloaded}</span>
      </Anim>
      {/* print setting to remember */}
      <Anim
        kf={[
          { offset: 0, opacity: 0, transform: 'translateX(24px)' },
          { offset: 0.62, opacity: 0, transform: 'translateX(24px)', easing: 'ease-out' },
          { offset: 0.7, opacity: 1, transform: 'none' },
          { offset: 1, opacity: 1, transform: 'none' },
        ]}
        className="absolute right-[5%] bottom-[7%] flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-[11px] whitespace-nowrap shadow-[0_4px_14px_rgba(0,0,0,0.14)]"
      >
        <Printer size={14} className="text-sub" />
        <span className="text-sub">{s.tutorial.scaleLabel}</span>
        <span className="rounded-md bg-accent-soft px-1.5 py-0.5 font-semibold text-accent">{s.tutorial.scaleValue}</span>
      </Anim>
      <Cursor
        path={[
          [0, 78, 92],
          [0.24, 50, 58],
          [0.29, 50, 58, true],
          [0.56, 62, 72],
          [0.72, 70, 78],
        ]}
      />
    </>
  )
}

const SCENES: { Scene: () => ReactNode; lines: number[] }[] = [
  { Scene: SceneData, lines: [0, 0.4, 0.62] },
  { Scene: SceneSpec, lines: [0, 0.44, 0.58] },
  { Scene: SceneDesign, lines: [0, 0.33, 0.6] },
  { Scene: SceneLayout, lines: [0, 0.3, 0.6] },
  { Scene: SceneOutput, lines: [0, 0.38, 0.6] },
]

/** a step's sentences: while playing, the one being shown is dark, earlier ones gray, later ones light; all dark at the end */
function Lines({ texts, times }: { texts: string[]; times: number[] }) {
  const FUT = 'var(--color-faint)'
  const CUR = 'var(--color-ink)'
  const PAST = 'var(--color-muted)'
  return (
    <ol className="mt-2 space-y-1 text-[14px] leading-snug">
      {texts.map((t, k) => {
        const a = times[k]
        const b = times[k + 1]
        const kf: Keyframe[] = a === 0 ? [{ offset: 0, color: CUR }] : [{ offset: 0, color: FUT }, { offset: a, color: FUT }, { offset: a + 0.03, color: CUR }]
        // when the step has played through, every sentence ends up dark again
        if (b !== undefined) kf.push({ offset: b, color: CUR }, { offset: b + 0.03, color: PAST }, { offset: 0.96, color: PAST }, { offset: 1, color: CUR })
        else kf.push({ offset: 1, color: CUR })
        return (
          <li key={t}>
            <Anim kf={kf}>{t}</Anim>
          </li>
        )
      })}
    </ol>
  )
}

// stage size the scenes are drawn for; thumbnails scale this down
const STAGE_W = 552
const STAGE_H = 345

/** a step's drawing as a small picture (finished frame); plays once each time `play` turns on */
export function SceneThumb({ index, play }: { index: number; play: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0.4)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setK(e.contentRect.width / STAGE_W))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const { Scene } = SCENES[index]
  return (
    <div ref={ref} className="relative aspect-[16/10] overflow-hidden bg-work">
      <div className="absolute top-0 left-0 origin-top-left" style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${k})` }}>
        <ClockCtx.Provider value={{ play, done: true, run: 0 }}>
          <Scene />
        </ClockCtx.Provider>
      </div>
    </div>
  )
}

// ---- popup ---------------------------------------------------------------------------------

export function Tutorial() {
  const at = useStore((st) => st.ui.tutorial)
  return at === false ? null : <TutorialDialog start={at} />
}

const GAP = 24 // px between slides on the track

function TutorialDialog({ start }: { start: number }) {
  const setUI = useStore((st) => st.setUI)
  const onHome = useStore((st) => st.ui.home)
  const n = SCENES.length
  const [i, setI] = useState(Math.max(0, Math.min(n - 1, start)))
  const [run, setRun] = useState(0)
  const [ended, setEnded] = useState(false)
  const [drag, setDrag] = useState<{ x0: number; dx: number } | null>(null)
  const go = (k: number) => {
    setEnded(false)
    setI(Math.max(0, Math.min(n - 1, k)))
  }
  const close = () => setUI({ tutorial: false })
  const last = i === n - 1

  useEffect(() => {
    // capture, so these keys don't also reach the editor behind the popup
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUI({ tutorial: false })
      else if (e.key === 'ArrowRight') {
        setEnded(false)
        setI((v) => Math.min(n - 1, v + 1))
      } else if (e.key === 'ArrowLeft') {
        setEnded(false)
        setI((v) => Math.max(0, v - 1))
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [setUI, n])

  // the story bar of the current step fills while its animation plays
  const fill = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = fill.current
    if (!el?.animate) return
    const a = el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: DUR, fill: 'both' })
    a.onfinish = () => setEnded(true)
    return () => a.cancel()
  }, [i, run])

  const startWork = () =>
    smoothly(() => {
      setUI({ tutorial: false, home: false })
      goStep(0)
    })

  // dragging past either end only gives a little
  const edge = drag && ((i === 0 && drag.dx > 0) || (last && drag.dx < 0))
  const dragPx = drag ? drag.dx * (edge ? 0.3 : 1) : 0
  const arrow = 'pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.15)] transition-colors'

  return createPortal(
    // anchored from the top so a taller last slide only grows downward
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/25 px-6 pt-[max(1.5rem,calc(50vh-300px))] pb-6 backdrop-blur-md" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal aria-label={s.tutorial.title} className="w-full max-w-[600px] overflow-hidden rounded-3xl bg-surface shadow-2xl">
        <div className="flex items-center justify-between px-6 pt-5 pb-2">
          <h2 className="text-[15px] font-bold">{s.tutorial.title}</h2>
          <IconButton label={s.common.close} onClick={close}>
            <X size={18} />
          </IconButton>
        </div>

        {/* story bars: watched, filling, waiting */}
        <div className="mx-6 mb-2 flex gap-1" role="tablist">
          {SCENES.map((_, k) => (
            <button key={k} type="button" role="tab" aria-selected={k === i} aria-label={s.tutorial.goTo(k + 1)} onClick={() => go(k)} className="group flex-1 py-1.5">
              <span className="block h-1 overflow-hidden rounded-full bg-line group-hover:bg-line-strong">
                {k < i && <span className="block h-full w-full bg-accent" />}
                {k === i && <span key={`${i}-${run}`} ref={fill} className="block h-full w-full origin-left bg-accent" />}
              </span>
            </button>
          ))}
        </div>

        <div className="relative mx-6 overflow-hidden">
          <div
            className="touch-pan-y select-none"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return
              e.currentTarget.setPointerCapture(e.pointerId)
              setDrag({ x0: e.clientX, dx: 0 })
            }}
            onPointerMove={(e) => drag && setDrag({ ...drag, dx: e.clientX - drag.x0 })}
            onPointerUp={() => {
              if (!drag) return
              if (Math.abs(drag.dx) > 60) go(i + (drag.dx < 0 ? 1 : -1))
              setDrag(null)
            }}
            onPointerCancel={() => setDrag(null)}
          >
            <div
              className="flex"
              style={{
                gap: GAP,
                transform: `translateX(calc(${-i * 100}% - ${i * GAP}px + ${dragPx}px))`,
                transition: drag ? 'none' : 'transform 560ms cubic-bezier(.32,.72,0,1)',
              }}
            >
              {SCENES.map(({ Scene, lines }, k) => {
                const slide = s.tutorial.slides[k]
                return (
                  <ClockCtx.Provider key={k} value={{ play: k === i, done: k < i, run: k === i ? run : 0 }}>
                    <section className="w-full shrink-0" aria-hidden={k !== i}>
                      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-work">
                        <Scene />
                      </div>
                      {/* fixed height so nothing below moves between steps */}
                      <div className="h-[128px] px-1 pt-5">
                        <h3 className="text-[18px] font-bold">
                          <span className="mr-1.5 text-accent tabular-nums">{k + 1}.</span>
                          {slide.title}
                        </h3>
                        <Lines texts={slide.lines} times={lines} />
                      </div>
                    </section>
                  </ClockCtx.Provider>
                )
              })}
            </div>
          </div>

          {/* controls over the stage; they stay put while slides move */}
          <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[16/10]">
            {i > 0 && (
              <div className="absolute top-1/2 left-2.5 -translate-y-1/2">
                <button type="button" aria-label={s.tutorial.prev} onClick={() => go(i - 1)} className={cx(arrow, 'bg-surface/95 text-ink hover:bg-surface')}>
                  <ChevronLeft size={18} />
                </button>
              </div>
            )}
            {!last && (
              <div className="absolute top-1/2 right-2.5 -translate-y-1/2">
                <button
                  type="button"
                  aria-label={s.tutorial.next}
                  onClick={() => go(i + 1)}
                  key={ended ? 'ended' : 'playing'}
                  className={cx(arrow, ended ? 'tut-pop bg-accent text-white hover:bg-accent-strong' : 'bg-surface/95 text-ink hover:bg-surface')}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
            {ended && (
              <button
                type="button"
                onClick={() => {
                  setEnded(false)
                  setRun((r) => r + 1)
                }}
                className="pointer-events-auto absolute bottom-2.5 left-2.5 flex h-7 items-center gap-1 rounded-full bg-surface/95 px-2.5 text-[12px] font-medium text-sub shadow-[0_2px_8px_rgba(0,0,0,0.12)] hover:text-ink"
              >
                <RotateCcw size={13} /> {s.tutorial.replay}
              </button>
            )}
          </div>
        </div>

        {last && onHome ? (
          <div className="flex justify-end px-6 pb-6">
            <Button variant="primary" onClick={startWork} key={ended ? 'ended' : 'playing'} className={cx(ended && 'tut-pop')}>
              {s.tutorial.done}
            </Button>
          </div>
        ) : (
          <div className="h-3" />
        )}
      </div>
    </div>,
    document.body,
  )
}
