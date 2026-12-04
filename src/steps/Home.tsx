// Intro page: one line about the tool, where to start, and the steps with pictures.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Check, ChevronDown, FileSpreadsheet, Globe, Mail, PlayCircle } from 'lucide-react'
import { LANGS, lang, s, setLang } from '../i18n'
import { smoothly } from '../lib/transition'
import { handOff } from '../lib/handoff'
import { useStore, type Step } from '../store/useStore'
import { Button, cx } from '../components/ui'
import { ThemeToggle } from '../components/ThemeToggle'
import { SceneThumb } from '../components/Tutorial'
import { newProject } from '../model/defaults'
import { CONTACT_EMAIL, contactHref } from '../config'
import { goStep } from '../App'

/** delay for the soft entrance of a part of the page */
const d = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

export function Home() {
  const project = useStore((st) => st.project)
  const { setUI, load } = useStore.getState()
  const hasWork = project.data.rows.length + project.faces[0].elements.length > 0

  // into the work screens with a soft fade
  const start = () =>
    smoothly(() => {
      setUI({ home: false })
      goStep(0)
    })
  const resume = () =>
    smoothly(() => {
      setUI({ home: false })
      goStep(Math.min(project.progress, 4) as Step)
    })
  // a list file dragged anywhere over the page: show where to drop it, then open it in the list step
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    let depth = 0
    const files = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const enter = (e: DragEvent) => {
      if (!files(e)) return
      depth++
      setDragging(true)
    }
    const leave = (e: DragEvent) => {
      if (!files(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const over = (e: DragEvent) => files(e) && e.preventDefault()
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const f = e.dataTransfer?.files[0]
      if (!f) return
      handOff(f)
      smoothly(() => {
        setUI({ home: false })
        goStep(0)
      })
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [setUI])

  const startOver = () => {
    if (!confirm(s.app.newConfirm)) return
    load(newProject())
    start()
  }

  return (
    <div className="h-full overflow-auto bg-surface">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-8 lg:px-12">
        {/* raised: the entrance animation makes each part its own layer, and the language menu must stay above the parts below */}
        <header className="enter relative z-20 flex h-20 shrink-0 items-center gap-2.5" style={d(0)}>
          <a
            href="#top"
            aria-label={s.app.name}
            onClick={(e) => {
              e.preventDefault()
              e.currentTarget.closest('.overflow-auto')?.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="-ml-2 flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors select-none hover:bg-panel"
          >
            <Logo size={38} />
            <Wordmark size={24} />
          </a>
          <span className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <LanguagePicker />
          </span>
        </header>

        <section className="grid flex-1 items-center gap-14 py-14 lg:grid-cols-[1fr_minmax(0,460px)]">
          <div>
            <h1 style={d(90)} className="enter text-[38px] leading-[1.22] font-bold tracking-[-0.03em] whitespace-pre-line text-ink lg:text-[48px]">{s.home.title}</h1>
            <p style={d(180)} className="enter mt-5 text-[17px] leading-relaxed text-sub lg:text-[19px]">
              {s.home.sub[0]}
              <Wordmark size="1em" />
            </p>
            <div style={d(270)} className="enter mt-9 flex flex-wrap items-center gap-2">
              {hasWork ? (
                <>
                  <Button size="lg" variant="primary" onClick={resume}>
                    {s.home.resume} <ArrowRight size={18} />
                  </Button>
                  <Button size="lg" onClick={startOver}>
                    {s.home.startOver}
                  </Button>
                </>
              ) : (
                <Button size="lg" variant="primary" onClick={start}>
                  {s.home.start} <ArrowRight size={18} />
                </Button>
              )}
              <Button size="lg" variant="ghost" onClick={() => setUI({ tutorial: 0 })}>
                <PlayCircle size={18} /> {s.home.tutorial}
              </Button>
            </div>
          </div>
          <SheetDrawing />
        </section>

        <section className="border-t border-line py-12">
          <h2 style={d(420)} className="enter mb-6 text-[20px] font-bold">{s.home.stepsTitle}</h2>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {s.app.steps.map((name, i) => (
              <StepCard key={name} delay={480 + i * 70} index={i} name={name} hint={s.app.stepHints[i]} onOpen={() => setUI({ tutorial: i })} />
            ))}
          </ol>
        </section>

        <p style={d(820)} className="enter flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line py-6 text-[13px] text-muted">
          <Mail size={14} />
          {s.home.contact}
          <a href={contactHref(s.home.contactSubject)} className="font-medium text-sub underline-offset-2 hover:text-accent hover:underline">
            {CONTACT_EMAIL}
          </a>
        </p>
      </div>
      <div
        aria-hidden={!dragging}
        className={cx(
          'pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-surface/70 p-8 backdrop-blur-sm transition-opacity duration-300',
          dragging ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div
          className={cx(
            'flex h-full w-full max-w-5xl flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-accent bg-accent-soft/60 transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]',
            dragging ? 'scale-100' : 'scale-95',
          )}
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-white">
            <FileSpreadsheet size={32} />
          </span>
          <span className="mt-1 text-[22px] font-bold text-ink">{s.data.drop}</span>
          <span className="text-[14px] text-sub">{s.data.formats}</span>
        </div>
      </div>
    </div>
  )
}

/** a step with its picture; the picture plays while hovered, a click opens that step's how-to */
function StepCard({ index, name, hint, onOpen, delay }: { index: number; name: string; hint: string; onOpen: () => void; delay: number }) {
  const [hover, setHover] = useState(false)
  return (
    <li className="enter" style={d(delay)}>
      <button
        type="button"
        aria-label={`${name} · ${s.home.stepOpen}`}
        onClick={onOpen}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        className="group block w-full text-left"
      >
        <span className="block overflow-hidden rounded-2xl ring-1 ring-line transition-shadow group-hover:shadow-[0_6px_20px_rgba(0,0,0,0.08)]">
          <SceneThumb index={index} play={hover} />
        </span>
        <span className="mt-3 flex items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-surface">{index + 1}</span>
          <span className="text-[15px] font-semibold">{name}</span>
        </span>
        <span className="mt-1 block text-[13px] leading-snug text-sub">{hint}</span>
      </button>
    </li>
  )
}

/** language menu: a small button that opens a list, current language checked */
function LanguagePicker() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = LANGS.find((l) => l.id === lang)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', out, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', out, true)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={s.home.language}
        onClick={() => setOpen(!open)}
        className={cx('flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-panel', open && 'bg-panel')}
      >
        <Globe size={16} className="text-sub" />
        {current?.label}
        <ChevronDown size={14} className={cx('text-muted transition-transform duration-300', open && 'rotate-180')} />
      </button>
      {/* always in the page so it can open and close softly: it grows out of the button, the names follow one after another */}
      <ul
        role="listbox"
        aria-label={s.home.language}
        inert={!open}
        className={cx(
          'absolute top-full right-0 z-30 mt-1.5 max-h-[min(70vh,520px)] w-48 origin-top-right overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-[0_12px_32px_rgba(0,0,0,0.14)]',
          'transition-[opacity,translate,scale,visibility] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]',
          open ? 'visible translate-y-0 scale-100 opacity-100' : 'invisible -translate-y-1 scale-[0.96] opacity-0',
        )}
      >
        {LANGS.map((l, i) => {
          const on = l.id === lang
          return (
            <li
              key={l.id}
              className={cx('transition-[opacity,translate] duration-300 ease-out', open ? 'translate-y-0 opacity-100' : '-translate-y-0.5 opacity-0')}
              style={{ transitionDelay: open ? `${40 + i * 16}ms` : '0ms' }}
            >
              <button
                type="button"
                role="option"
                lang={l.id}
                aria-selected={on}
                onClick={() => {
                  setOpen(false)
                  if (!on) smoothly(() => setLang(l.id))
                }}
                className={cx('flex h-9 w-full items-center justify-between rounded-lg px-3 text-left text-[14px] transition-colors hover:bg-panel', on ? 'font-semibold text-ink' : 'text-sub')}
              >
                {l.label}
                {on && <Check size={15} className="text-accent" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** NameFill symbol: a badge on a lanyard clip with a folded-ribbon N (logo/namefill/symbol.svg) */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" aria-hidden className="shrink-0">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill="#3182F6"
        d="M 124 88 H 388 A 56 56 0 0 1 444 144 V 400 A 56 56 0 0 1 388 456 H 124 A 56 56 0 0 1 68 400 V 144 A 56 56 0 0 1 124 88 Z M 212 122 H 300 A 11 11 0 0 1 311 133 A 11 11 0 0 1 300 144 H 212 A 11 11 0 0 1 201 133 A 11 11 0 0 1 212 122 Z"
      />
      <rect x="234" y="42" width="44" height="96" rx="22" fill="#1B64DA" />
      <line x1="174" y1="210" x2="338" y2="352" stroke="#93C5FD" strokeWidth="52" strokeLinecap="round" />
      <rect x="148" y="184" width="52" height="194" rx="26" fill="#FFFFFF" />
      <rect x="312" y="184" width="52" height="194" rx="26" fill="#FFFFFF" />
    </svg>
  )
}

/** the name as in the wordmark: first part in ink, second in blue */
export function Wordmark({ size = 18 }: { size?: number | string }) {
  const [a, b] = s.app.brand
  return (
    <span className="font-extrabold tracking-[-0.02em] whitespace-nowrap" style={{ fontSize: size }}>
      <span className="text-ink">{a}</span>
      <span className="text-accent dark:text-[#60A5FA]">{b}</span>
    </span>
  )
}

/** an A4 sheet of finished tags, drawn plainly, with the practice list's placeholder names */
function SheetDrawing() {
  const people = s.data.sampleRows.slice(1, 9)
  return (
    <div style={d(240)} className="enter hidden justify-center rounded-3xl bg-panel px-10 py-10 lg:flex" aria-hidden>
      <div className="grid aspect-[210/297] w-[300px] grid-cols-2 content-center gap-2.5 bg-paper p-4 shadow-[0_10px_30px_rgba(0,0,0,0.10)]">
        {people.map(([org, name, title]) => (
          <div key={name} className="relative flex aspect-[90/60] flex-col items-center justify-center px-2 outline outline-1 outline-[#e3e6ea]">
            <span className="max-w-full truncate text-[7px] text-paper-muted">{org}</span>
            <span className="mt-0.5 max-w-full truncate text-[15px] leading-tight font-bold text-paper-ink">{name}</span>
            <span className="mt-0.5 max-w-full truncate text-[7px] text-paper-sub">{title}</span>
            <span className="absolute inset-x-0 top-0 h-1 bg-accent" />
          </div>
        ))}
      </div>
    </div>
  )
}
