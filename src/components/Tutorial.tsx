// How-to popup: one short looping animation per step (a cursor working on a simplified screen),
// a sentence or two under it, and dots to move between steps.
// The animations are plain Web Animations on divs, so they work offline and need no video files.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, Mail, Wand2, X } from 'lucide-react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, IconButton, cx } from './ui'
import { CONTACT_EMAIL, contactHref } from '../config'
import { goStep } from '../App'

const LOOP = 5600 // ms, one run of a scene
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- animation helpers ----------------------------------------------------------------
// All times are fractions of LOOP (0..1). Everything returns to its first state at the end so the loop is seamless.

function Anim({ kf, className, style, children }: { kf: Keyframe[]; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el?.animate) return
    const a = el.animate(kf, { duration: LOOP, iterations: Infinity, fill: 'both' })
    // with reduced motion, hold a finished-looking frame instead of moving
    if (reduceMotion) {
      a.currentTime = LOOP * 0.85
      a.pause()
    }
    return () => a.cancel()
    // keyframes are fixed for the life of a scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  )
}

const END = 0.95
/** hidden until t, then fades in */
const appear = (t: number): Keyframe[] => [
  { offset: 0, opacity: 0, transform: 'translateY(4px)' },
  { offset: t, opacity: 0, transform: 'translateY(4px)', easing: 'ease-out' },
  { offset: Math.min(t + 0.05, END), opacity: 1, transform: 'none' },
  { offset: END, opacity: 1, transform: 'none' },
  { offset: 1, opacity: 0, transform: 'none' },
]
/** shown until t, then fades out */
const vanish = (t: number): Keyframe[] => [
  { offset: 0, opacity: 1 },
  { offset: t, opacity: 1 },
  { offset: t + 0.04, opacity: 0 },
  { offset: END, opacity: 0 },
  { offset: 1, opacity: 1 },
]
/** shown from t until u */
const between = (t: number, u: number): Keyframe[] => [
  { offset: 0, opacity: 0 },
  { offset: t, opacity: 0 },
  { offset: t + 0.04, opacity: 1 },
  { offset: u, opacity: 1 },
  { offset: u + 0.04, opacity: 0 },
  { offset: 1, opacity: 0 },
]

type Way = [t: number, x: number, y: number, click?: boolean]
const ease = 'cubic-bezier(.45,0,.2,1)'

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
      <Anim kf={[{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 0.92 }, { opacity: 0, offset: 0.97 }, { opacity: 0 }]} className="pointer-events-none absolute inset-0 z-20">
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
    <div className={cx('absolute rounded-xl bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)]', className)} style={box(x, y, w, h)}>
      {children}
    </div>
  )
}

function MiniTag({ org, name, title, className }: { org: string; name: string; title: string; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center leading-tight', className)}>
      <span className="text-[8px] text-muted">{org}</span>
      <span className="my-0.5 text-[15px] font-bold text-ink">{name}</span>
      <span className="text-[8px] text-sub">{title}</span>
    </div>
  )
}

// ---- scenes -----------------------------------------------------------------------------

function SceneData() {
  const rows = [
    ['기획조정실', '김서연', '실장'],
    ['기획조정실', '이도윤', '주무관'],
    ['디지털혁신과', '박지호', '과장'],
    ['디지털혁신과', '최하은', '사무관'],
  ]
  return (
    <>
      <Panel x={12} y={12} w={76} h={76}>
        <Anim kf={vanish(0.4)} className="absolute inset-[7%] flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#d1d6db] text-[12px] text-sub">
          <FileSpreadsheet size={22} className="text-muted" />
          {s.data.drop}
        </Anim>
        <div className="absolute inset-[7%] text-[11px]">
          <Anim kf={appear(0.44)} className="grid grid-cols-3 border-b border-line pb-1.5 font-semibold text-muted">
            <span>소속</span>
            <span>이름</span>
            <span>직함</span>
          </Anim>
          {rows.map((r, i) => (
            <Anim key={r[1]} kf={appear(0.48 + i * 0.04)} className="grid grid-cols-3 border-b border-line py-1.5 text-ink">
              {r.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </Anim>
          ))}
        </div>
      </Panel>
      {/* the file being dragged in, moving with the pointer */}
      <Anim
        kf={[
          { offset: 0, left: '80%', top: '6%', opacity: 0, transform: 'scale(1)' },
          { offset: 0.08, left: '80%', top: '6%', opacity: 1, transform: 'scale(1)', easing: ease },
          { offset: 0.14, left: '80%', top: '6%', opacity: 1, transform: 'scale(1.04)', easing: ease },
          { offset: 0.36, left: '46%', top: '46%', opacity: 1, transform: 'scale(1.04)' },
          { offset: 0.4, left: '46%', top: '46%', opacity: 0, transform: 'scale(.7)' },
          { offset: 1, left: '46%', top: '46%', opacity: 0, transform: 'scale(.7)' },
        ]}
        className="absolute z-10 flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium shadow-[0_4px_14px_rgba(0,0,0,0.14)]"
      >
        <FileSpreadsheet size={15} className="text-ok" /> 명단.xlsx
      </Anim>
      <Cursor
        path={[
          [0, 92, 20],
          [0.1, 86, 12],
          [0.14, 86, 12],
          [0.36, 52, 52],
          [0.42, 52, 52],
          [0.7, 72, 82],
        ]}
      />
    </>
  )
}

function SceneSpec() {
  const sizes = ['90×60', '100×70', '86×54']
  return (
    <>
      <Panel x={5} y={9} w={42} h={82} className="p-[4%]">
        <p className="mb-2 text-[11px] font-semibold">명찰 크기</p>
        <div className="grid grid-cols-3 gap-1.5">
          {sizes.map((z, i) => (
            <div key={z} className="relative flex h-11 items-center justify-center rounded-lg bg-panel text-[11px] font-medium text-sub">
              {z}
              {i === 0 && <Anim kf={vanish(0.27)} className="absolute inset-0 rounded-lg ring-2 ring-accent" />}
              {i === 1 && <Anim kf={appear(0.27)} className="absolute inset-0 rounded-lg ring-2 ring-accent" />}
            </div>
          ))}
        </div>
        <p className="mt-4 mb-2 text-[11px] font-semibold">앞뒷면</p>
        {['앞면만', '반 접기'].map((o, i) => (
          <div key={o} className="relative mb-1.5 flex h-9 items-center rounded-lg bg-panel px-3 text-[11px] font-medium text-sub">
            {o}
            {i === 0 && <Anim kf={vanish(0.6)} className="absolute inset-0 rounded-lg ring-2 ring-accent" />}
            {i === 1 && <Anim kf={appear(0.6)} className="absolute inset-0 rounded-lg ring-2 ring-accent" />}
          </div>
        ))}
      </Panel>
      {/* the tag: grows to the new size, then gets its folded-over back */}
      <Anim
        kf={[
          { offset: 0, top: '33%', width: '30%' },
          { offset: 0.28, top: '33%', width: '30%', easing: ease },
          { offset: 0.36, top: '31%', width: '33%' },
          { offset: 0.6, top: '31%', width: '33%', easing: ease },
          { offset: 0.68, top: '12%', width: '33%' },
          { offset: END, top: '12%', width: '33%', easing: ease },
          { offset: 1, top: '33%', width: '30%' },
        ]}
        className="absolute left-[58%]"
      >
        <Anim
          kf={[{ offset: 0, aspectRatio: '90 / 60' }, { offset: 0.28, aspectRatio: '90 / 60', easing: ease }, { offset: 0.36, aspectRatio: '100 / 70' }, { offset: END, aspectRatio: '100 / 70' }, { offset: 1, aspectRatio: '90 / 60' }]}
          className="relative bg-white shadow-[0_4px_14px_rgba(0,0,0,0.10)]"
        >
          <MiniTag org="기획조정실" name="김서연" title="실장" className="absolute inset-0" />
        </Anim>
        <Anim kf={appear(0.66)} className="relative aspect-[100/70] border-t-2 border-dashed border-accent bg-white shadow-[0_4px_14px_rgba(0,0,0,0.10)]">
          <MiniTag org="기획조정실" name="김서연" title="실장" className="absolute inset-0 rotate-180 opacity-40" />
        </Anim>
      </Anim>
      <Cursor
        path={[
          [0, 70, 90],
          [0.22, 25, 28],
          [0.25, 25, 28, true],
          [0.52, 20, 68],
          [0.56, 20, 68, true],
          [0.8, 48, 88],
        ]}
      />
    </>
  )
}

function SceneDesign() {
  return (
    <>
      <Panel x={4} y={8} w={27} h={84} className="p-[3%]">
        <div className="flex items-center gap-1.5 rounded-lg bg-panel px-2 py-2.5 text-[10px] font-semibold">
          <Wand2 size={13} className="text-accent" />
          기본 배치 만들기
        </div>
        {[70, 55, 62].map((w) => (
          <div key={w} className="mt-2.5 h-2 rounded bg-panel" style={{ width: `${w}%` }} />
        ))}
      </Panel>
      {/* person switcher above the canvas */}
      <div className="absolute top-[7%] left-[52%] flex h-7 w-[28%] items-center justify-between rounded-lg bg-white px-2 text-[11px] text-sub shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
        <ChevronLeft size={13} />
        <span className="relative tabular-nums">
          <Anim kf={vanish(0.64)}>1 / 8</Anim>
          <Anim kf={appear(0.64)} className="absolute inset-0">
            2 / 8
          </Anim>
        </span>
        <ChevronRight size={13} />
      </div>
      <div className="absolute top-[24%] left-[42%] aspect-[90/60] w-[48%] bg-white shadow-[0_4px_14px_rgba(0,0,0,0.10)]">
        <Anim kf={between(0.3, 0.64)} className="absolute inset-0">
          <MiniTag org="기획조정실" name="김서연" title="실장" className="h-full scale-125" />
        </Anim>
        <Anim kf={appear(0.65)} className="absolute inset-0">
          <MiniTag org="기획조정실" name="이도윤" title="주무관" className="h-full scale-125" />
        </Anim>
        {/* selection outline on the name, as in the editor */}
        <Anim kf={between(0.3, 0.64)} className="absolute top-[37%] left-[30%] h-[28%] w-[40%] border border-accent" />
      </div>
      <Cursor
        path={[
          [0, 40, 92],
          [0.2, 16, 17],
          [0.24, 16, 17, true],
          [0.55, 76, 11],
          [0.6, 76, 11, true],
          [0.85, 82, 50],
        ]}
      />
    </>
  )
}

function SceneLayout() {
  const people = [
    ['기획조정실', '김서연', '실장'],
    ['기획조정실', '이도윤', '주무관'],
    ['디지털혁신과', '박지호', '과장'],
    ['디지털혁신과', '최하은', '사무관'],
    ['대외협력팀', '정민준', '팀장'],
    ['대외협력팀', '강수아', '연구원'],
    ['초청', '윤시우', '위원'],
    ['초청', '남궁하늘', '교수'],
  ]
  return (
    <>
      <Panel x={5} y={9} w={38} h={82} className="p-[4%]">
        <p className="mb-2 text-[11px] font-semibold">한 장에 넣을 개수</p>
        {['4개', '8개'].map((o, i) => (
          <div key={o} className="relative mb-1.5 flex h-10 items-center rounded-lg bg-panel px-3 text-[11px] font-medium text-sub">
            {i === 0 && <Anim kf={vanish(0.34)} className="absolute inset-0 rounded-lg bg-accent-soft ring-2 ring-accent" />}
            {i === 1 && <Anim kf={appear(0.34)} className="absolute inset-0 rounded-lg bg-accent-soft ring-2 ring-accent" />}
            <span className="relative">{o}</span>
          </div>
        ))}
      </Panel>
      <div className="absolute top-[8%] left-[56%] aspect-[210/297] h-[84%] bg-white shadow-[0_4px_14px_rgba(0,0,0,0.10)]">
        <Anim kf={vanish(0.36)} className="absolute inset-[6%] grid grid-cols-2 content-center gap-[6%]">
          {people.slice(0, 4).map((p) => (
            <div key={p[1]} className="aspect-[90/60] outline outline-1 outline-[#e3e6ea]">
              <MiniTag org={p[0]} name={p[1]} title={p[2]} className="h-full origin-center scale-[.7]" />
            </div>
          ))}
        </Anim>
        <div className="absolute inset-[6%] grid grid-cols-2 content-center gap-[4%]">
          {people.map((p, i) => (
            <Anim key={p[1]} kf={appear(0.38 + i * 0.02)} className="aspect-[90/60] outline outline-1 outline-[#e3e6ea]">
              <MiniTag org={p[0]} name={p[1]} title={p[2]} className="h-full origin-center scale-[.6]" />
            </Anim>
          ))}
        </div>
      </div>
      <Cursor
        path={[
          [0, 40, 92],
          [0.28, 28, 47],
          [0.32, 28, 47, true],
          [0.7, 46, 86],
        ]}
      />
    </>
  )
}

function SceneOutput() {
  return (
    <>
      <Panel x={22} y={16} w={56} h={68} className="flex flex-col items-center justify-center gap-1">
        <p className="text-[15px] font-bold">8명 · 용지 2장</p>
        <p className="text-[11px] text-sub">A4 · 한 장에 4개</p>
        <div className="mt-4 flex h-9 w-[46%] items-center justify-center rounded-lg bg-accent text-[12px] font-semibold text-white">PDF 저장</div>
      </Panel>
      {/* the saved file */}
      <Anim
        kf={[
          { offset: 0, opacity: 0, transform: 'translateY(30px) scale(.8)' },
          { offset: 0.38, opacity: 0, transform: 'translateY(30px) scale(.8)', easing: 'cubic-bezier(.2,.8,.3,1.2)' },
          { offset: 0.48, opacity: 1, transform: 'none' },
          { offset: END, opacity: 1, transform: 'none' },
          { offset: 1, opacity: 0, transform: 'none' },
        ]}
        className="absolute top-[6%] right-[5%] flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium shadow-[0_4px_14px_rgba(0,0,0,0.14)]"
      >
        <FileText size={15} className="text-danger" /> 명찰.pdf
      </Anim>
      <Anim kf={appear(0.5)} className="absolute bottom-[5%] left-1/2 -translate-x-1/2">
        <span className="block rounded-full bg-ink px-3 py-1 text-[11px] text-white">PDF를 저장했어요</span>
      </Anim>
      <Cursor
        path={[
          [0, 78, 92],
          [0.26, 52, 66],
          [0.31, 52, 66, true],
          [0.75, 66, 86],
        ]}
      />
    </>
  )
}

const SCENES = [SceneData, SceneSpec, SceneDesign, SceneLayout, SceneOutput]

// ---- popup --------------------------------------------------------------------------------

export function Tutorial() {
  const open = useStore((st) => st.ui.tutorial)
  return open ? <TutorialDialog /> : null
}

function TutorialDialog() {
  const setUI = useStore((st) => st.setUI)
  const onHome = useStore((st) => st.ui.home)
  const [i, setI] = useState(0)
  const n = SCENES.length
  const clamp = (k: number) => Math.max(0, Math.min(n - 1, k))
  const go = (k: number) => setI(clamp(k))
  const close = () => setUI({ tutorial: false })

  useEffect(() => {
    // capture, so these keys don't also reach the editor behind the popup
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUI({ tutorial: false })
      else if (e.key === 'ArrowRight') setI((v) => Math.min(SCENES.length - 1, v + 1))
      else if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1))
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [setUI])

  // swipe on the stage, like a photo carousel
  const swipe = useRef<number | null>(null)
  const Scene = SCENES[i]
  const slide = s.tutorial.slides[i]
  const last = i === n - 1

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal aria-label={s.tutorial.title} className="w-full max-w-[600px] rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="text-[15px] font-bold">
            {s.tutorial.title}
            <span className="ml-2 text-[13px] font-medium text-muted tabular-nums">
              {i + 1} / {n}
            </span>
          </h2>
          <IconButton label={s.common.close} onClick={close}>
            <X size={18} />
          </IconButton>
        </div>

        <div className="relative mx-6">
          <div
            key={i}
            className="relative aspect-[16/10] touch-pan-y overflow-hidden rounded-2xl bg-work select-none"
            onPointerDown={(e) => (swipe.current = e.clientX)}
            onPointerUp={(e) => {
              if (swipe.current === null) return
              const dx = e.clientX - swipe.current
              swipe.current = null
              if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1))
            }}
          >
            <Scene />
          </div>
          {i > 0 && (
            <button
              type="button"
              aria-label={s.tutorial.prev}
              onClick={() => go(i - 1)}
              className="absolute top-1/2 left-2.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-ink shadow-[0_2px_8px_rgba(0,0,0,0.15)] hover:bg-white"
            >
              <ChevronLeft size={18} />
            </button>
          )}
          {!last && (
            <button
              type="button"
              aria-label={s.tutorial.next}
              onClick={() => go(i + 1)}
              className="absolute top-1/2 right-2.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-ink shadow-[0_2px_8px_rgba(0,0,0,0.15)] hover:bg-white"
            >
              <ChevronRight size={18} />
            </button>
          )}
        </div>

        <div className="mt-4 flex justify-center gap-1.5" role="tablist">
          {SCENES.map((_, k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === i}
              aria-label={s.tutorial.goTo(k + 1)}
              onClick={() => go(k)}
              className={cx('h-1.5 rounded-full transition-all duration-300', k === i ? 'w-5 bg-accent' : 'w-1.5 bg-[#d1d6db] hover:bg-[#b0b8c1]')}
            />
          ))}
        </div>

        <div className="px-7 pt-4 pb-6">
          <h3 className="text-[18px] font-bold">
            <span className="mr-1.5 text-accent">{i + 1}.</span>
            {slide.title}
          </h3>
          <p className="mt-1.5 min-h-[44px] text-[14px] leading-relaxed text-sub">{slide.body}</p>
          {last && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <a href={contactHref(s.home.contactSubject)} className="flex items-center gap-1.5 text-[12px] text-muted hover:text-accent">
                <Mail size={13} /> {s.tutorial.contact} · {CONTACT_EMAIL}
              </a>
              {onHome && (
                <Button
                  variant="primary"
                  onClick={() => {
                    setUI({ tutorial: false, home: false })
                    goStep(0)
                  }}
                >
                  {s.tutorial.done}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
