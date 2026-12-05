// Intro page: one line about the tool, where to start, and the steps with pictures.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, FileSpreadsheet, Globe, Heart, Mail, PlayCircle } from 'lucide-react'
import { LANGS, lang, s, setLang } from '../i18n'
import { smoothly } from '../lib/transition'
import { handOff } from '../lib/handoff'
import { useStore, type Step } from '../store/useStore'
import { Button, cx } from '../components/ui'
import { ThemeToggle } from '../components/ThemeToggle'
import { SceneThumb } from '../components/Tutorial'
import { HomeFaq } from '../components/HomeFaq'
import { FaceCanvas } from '../components/FaceCanvas'
import { usePreload } from '../lib/hooks'
import { defaultSpec, newProject } from '../model/defaults'
import { DEFAULT_BRAND, buildTemplate, sampleRow, type Brand, type DesignTemplate } from '../model/designTemplates'
import { ALL_TEMPLATES } from '../model/themeTemplates'
import { guessFields } from '../model/fieldMatch'
import type { Face, Row } from '../model/types'
import { CONTACT_EMAIL, SPONSOR_URL, contactHref } from '../config'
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
  // a design picked on a shelf: a new tag with that design in those colours, then on to the list as usual
  const startWith = (t: DesignTemplate, brand: Brand) => {
    if (hasWork && !confirm(s.app.newConfirm)) return
    const p = newProject()
    const fields = guessFields([], [], null)
    Object.assign(p.faces[0], buildTemplate(t, { ...TAG_SIZE, brand, fields }), { template: t.id })
    try {
      // the design step's colour picker starts from these
      localStorage.setItem(BRAND_KEY, JSON.stringify(brand))
    } catch {
      /* private mode */
    }
    load(p)
    start()
  }

  const page = useRef<HTMLDivElement>(null)
  useReveal(page)
  // the top bar starts blurring what is under it once the page scrolls
  const [scrolled, setScrolled] = useState(false)

  return (
    <div ref={page} className="h-full overflow-x-hidden overflow-y-auto bg-surface" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}>
      {/* the top bar runs edge to edge; once the page scrolls under it, what passes behind is blurred, fading out below the bar (.top-blur, .top-fade in index.css).
          The bar has no entrance animation itself: an animated ancestor would keep the blur from reaching what is behind */}
      <div className="sticky top-0 z-30">
        <span aria-hidden className={cx('top-blur pointer-events-none absolute inset-x-0 top-0 h-[120px] transition-opacity duration-300', scrolled ? 'opacity-100' : 'opacity-0')} />
        <span aria-hidden className={cx('top-fade pointer-events-none absolute inset-0 transition-opacity duration-300', scrolled ? 'opacity-100' : 'opacity-0')} />
        <header className="relative mx-auto flex h-[72px] max-w-6xl items-center gap-2.5 px-8 max-sm:px-5 lg:px-12">
          <a
            href="#top"
            aria-label={s.app.name}
            onClick={(e) => {
              e.preventDefault()
              e.currentTarget.closest('.overflow-y-auto')?.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            style={d(0)}
            className="enter relative -ml-2 flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors select-none hover:bg-panel"
          >
            <Logo size={38} />
            <Wordmark size={24} />
          </a>
          <span className="enter relative ml-auto flex items-center gap-1" style={d(0)}>
            <ThemeToggle />
            <LanguagePicker />
          </span>
        </header>
      </div>
      <div className="mx-auto flex min-h-[calc(100%-72px)] max-w-6xl flex-col px-8 max-sm:px-5 lg:px-12">
        <section className="grid flex-1 items-center gap-14 py-12 lg:grid-cols-[1fr_minmax(0,460px)]">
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
          <h2 style={d(420)} className="enter mb-8 text-[32px] leading-tight font-bold tracking-[-0.03em] max-sm:text-[26px]">{s.home.stepsTitle}</h2>
          <ol className="grid gap-5 sm:grid-cols-12 lg:grid-cols-5">
            {s.app.steps.map((name, i) => (
              <StepCard key={name} delay={480 + i * 70} index={i} name={name} hint={s.app.stepHints[i]} onOpen={() => setUI({ tutorial: i })} />
            ))}
          </ol>
        </section>

        <UseCases onPick={startWith} />

        <HomeFaq />

        <div className="reveal flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line py-6 text-[13px] text-muted">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Mail size={14} />
            {s.home.contact}
            <a href={contactHref(s.home.contactSubject)} className="font-medium text-sub underline-offset-2 hover:text-accent hover:underline">
              {CONTACT_EMAIL}
            </a>
          </p>
          <a
            href={SPONSOR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group/sp ml-auto flex items-center gap-1.5 font-medium text-sub underline-offset-2 hover:text-accent hover:underline"
          >
            <Heart size={14} className="text-muted transition-colors group-hover/sp:fill-[#f04452] group-hover/sp:text-[#f04452]" />
            {s.sponsor.home}
          </a>
        </div>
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
/** parts marked .reveal fade up once they scroll into view */
function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(
      (seen) =>
        seen.forEach((e) => {
          if (!e.isIntersecting) return
          e.target.classList.add('shown')
          io.unobserve(e.target)
        }),
      { root: el, rootMargin: '0px 0px -8% 0px', threshold: 0.1 },
    )
    el.querySelectorAll('.reveal').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [root])
}

/**
 * Which ready-made designs each situation shows, and in which colours (ids from src/model/*Templates.ts).
 * To show another design on a shelf, add its id here; the shelf order follows s.uses.items.
 */
const SHELVES: Record<string, { brand: Brand; templates: string[] }> = {
  meeting: { brand: DEFAULT_BRAND, templates: ['tent', 'company', 'civic', 'corner', 'starter'] },
  conference: { brand: { main: '#1e2f4f', accent: '#e07a5f' }, templates: ['summit', 'lecture', 'academic', 'gallery', 'profile'] },
  onboarding: { brand: { main: '#2f5d50', accent: '#d4a373' }, templates: ['hello', 'photo', 'circles', 'hairline'] },
  kids: { brand: { main: '#f08a24', accent: '#3fa7d6' }, templates: ['sunny', 'crayon', 'blocks', 'pocket', 'notebook', 'chalkboard'] },
  sports: { brand: { main: '#2453b3', accent: '#ffc83d' }, templates: ['team', 'track', 'crew', 'volunteer', 'camp'] },
  wedding: { brand: { main: '#6d2e46', accent: '#d89a8a' }, templates: ['grace', 'confetti', 'piano', 'snow'] },
}
const BRAND_KEY = 'nametag-brand'
const TAG_W = 220
const TAG_SIZE = (() => {
  const { width: W, height: H, bleed } = defaultSpec()
  return { W, H, bleed }
})()

/** situations it is made for, as shelves: the situation in one line, then its photo and the designs that suit it, side by side */
function UseCases({ onPick }: { onPick: (t: DesignTemplate, brand: Brand) => void }) {
  // one made-up tag size and person per shelf, so every card reads like a real tag for that event
  const project = useMemo(() => newProject(), [])
  const fields = useMemo(() => guessFields([], [], null), [])
  const shelves = useMemo(
    () =>
      s.uses.items.map((u, i) => {
        const cfg = SHELVES[u.id] ?? { brand: DEFAULT_BRAND, templates: [] }
        const people = s.data.sampleRows.slice(1)
        const row: Row = { ...sampleRow(fields) }
        if (fields.org) row[fields.org] = u.who[0]
        if (fields.title) row[fields.title] = u.who[1]
        if (fields.name) row[fields.name] = people[i % people.length][1]
        const cards = cfg.templates
          .map((id) => ALL_TEMPLATES.find((t) => t.id === id))
          .filter((t): t is DesignTemplate => !!t)
          .map((t) => ({ t, face: { id: `${u.id}-${t.id}`, name: s.tpl.names[t.id], ...buildTemplate(t, { ...TAG_SIZE, brand: cfg.brand, fields }) } as Face }))
        return { u, brand: cfg.brand, row, cards }
      }),
    [fields],
  )
  const faces = useMemo(() => shelves.flatMap((sh) => sh.cards.map((c) => c.face)), [shelves])
  const rows = useMemo(() => shelves.map((sh) => sh.row), [shelves])
  usePreload(project, faces, rows)

  return (
    <section className="border-t border-line py-14">
      <h2 className="reveal mb-10 text-[32px] leading-tight font-bold tracking-[-0.03em] max-sm:mb-8 max-sm:text-[26px]">{s.uses.title}</h2>
      <div className="space-y-14 max-sm:space-y-10">
        {shelves.map((sh) => (
          <Shelf key={sh.u.id} title={sh.u.title} hook={sh.u.hook}>
            <UsePicture id={sh.u.id} alt={sh.u.title} className="h-[340px] shrink-0 snap-start max-sm:h-[240px]" />
            {sh.cards.map(({ t, face }) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onPick(t, sh.brand)}
                aria-label={`${s.tpl.names[t.id]}, ${s.uses.start}`}
                className="group/card flex h-[340px] w-[280px] shrink-0 snap-start flex-col rounded-3xl bg-panel p-6 text-left transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.10)] max-sm:h-[240px] max-sm:w-[220px] max-sm:p-4"
              >
                <span className="flex flex-1 items-center justify-center">
                  <FaceCanvas
                    face={face}
                    project={project}
                    row={sh.row}
                    width={TAG_W}
                    // on a phone the card is narrower than the tag: shrink it whole, keeping its shape (the inline size would squash it)
                    style={{ maxWidth: '100%', height: 'auto' }}
                    className="rounded-[4px] shadow-[0_1px_2px_rgba(0,0,0,0.08),0_10px_28px_rgba(0,0,0,0.12)] transition-transform duration-300 ease-out group-hover/card:scale-[1.03]"
                  />
                </span>
                <span className="mt-4 block text-[16px] font-semibold text-ink max-sm:mt-2 max-sm:text-[14px]">{s.tpl.names[t.id]}</span>
                <span className="mt-1 flex items-center gap-0.5 text-[14px] text-accent max-sm:text-[13px]">
                  {s.uses.start} <ChevronRight size={15} className="transition-transform group-hover/card:translate-x-0.5 rtl:rotate-180" />
                </span>
              </button>
            ))}
          </Shelf>
        ))}
      </div>
    </section>
  )
}

/** a heading in two tones and a row that scrolls sideways, running out to the window edge; arrows on wide screens */
function Shelf({ title, hook, children }: { title: string; hook: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ start: true, end: false })
  // how far the heading sits from the window edge: the row starts its cards there, and snaps back to it
  const [gutter, setGutter] = useState(0)
  const measure = () => {
    const el = row.current
    if (!el) return
    const x = Math.abs(el.scrollLeft)
    setEnds({ start: x < 4, end: x + el.clientWidth > el.scrollWidth - 4 })
    setGutter(Math.max(0, Math.round(el.parentElement?.getBoundingClientRect().left ?? 0)))
  }
  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  // the arrows glide the row about a screen's width, easing in and out, and stop with a card lined up under the heading.
  // Snapping is paused while it glides, otherwise the browser would cut the motion short.
  const glide = useRef(0)
  const move = (dir: 1 | -1) => {
    const el = row.current
    if (!el) return
    const rtl = getComputedStyle(el).direction === 'rtl'
    const max = el.scrollWidth - el.clientWidth
    const [lo, hi] = rtl ? [-max, 0] : [0, max]
    const from = el.scrollLeft
    const want = from + dir * (rtl ? -1 : 1) * el.clientWidth * 0.75
    // the card start nearest to where a screen's width would land
    const box = el.getBoundingClientRect()
    const line = rtl ? box.right - gutter : box.left + gutter
    let to = want
    let best = Infinity
    for (const c of el.children) {
      const r = c.getBoundingClientRect()
      const at = from + (rtl ? r.right - line : r.left - line)
      if (Math.abs(at - want) < best) [best, to] = [Math.abs(at - want), at]
    }
    to = Math.min(hi, Math.max(lo, to))
    cancelAnimationFrame(glide.current)
    el.style.scrollSnapType = 'none'
    const t0 = performance.now()
    const ms = 700
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      el.scrollLeft = from + (to - from) * ease(t)
      if (t < 1) glide.current = requestAnimationFrame(step)
      else el.style.scrollSnapType = ''
    }
    glide.current = requestAnimationFrame(step)
  }
  const arrow = 'flex h-9 w-9 items-center justify-center rounded-full bg-panel text-ink transition-[background-color,opacity] hover:bg-panel-2 disabled:opacity-30 disabled:hover:bg-panel'
  return (
    <div className="reveal">
      <div className="flex items-end gap-6">
        <h3 className="text-[26px] leading-[1.3] font-bold tracking-[-0.03em] text-balance max-sm:text-[21px]">
          {/* one line on wide screens; on a phone the situation and the hook each get their own line, so nothing breaks mid-phrase */}
          <span className="text-ink max-sm:block">{title}.</span>
          <span className="max-sm:hidden"> </span>
          <span className="text-muted max-sm:mt-0.5 max-sm:block">{hook.replace(/\n/g, ' ')}</span>
        </h3>
        <span className="ml-auto flex shrink-0 gap-2 max-md:hidden">
          <button type="button" aria-label={s.uses.prev} disabled={ends.start} onClick={() => move(-1)} className={arrow}>
            <ChevronLeft size={18} className="rtl:rotate-180" />
          </button>
          <button type="button" aria-label={s.uses.next} disabled={ends.end} onClick={() => move(1)} className={arrow}>
            <ChevronRight size={18} className="rtl:rotate-180" />
          </button>
        </span>
      </div>
      {/* the row is as wide as the window; its padding puts the first card back in line with the heading */}
      <div
        ref={row}
        onScroll={measure}
        style={{ marginInline: 'calc(50% - 50vw)', paddingInline: gutter, scrollPaddingInline: gutter }}
        className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pt-1 pb-6 [scrollbar-width:none] max-sm:mt-4 max-sm:gap-3 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </div>
  )
}

/** the photo for a situation (public/usecases/<id>.jpg); until there is one, the tag design itself on a soft backdrop */
function UsePicture({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const [photo, setPhoto] = useState(true)
  const [loaded, setLoaded] = useState(false)
  return (
    <div className={cx('relative aspect-[4/3] overflow-hidden rounded-3xl bg-panel', className)}>
      {photo ? (
        <img
          src={`usecases/${id}.jpg`}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setPhoto(false)}
          className={cx('h-full w-full object-cover transition-[opacity,scale] duration-1000 ease-out', loaded ? 'scale-100 opacity-100' : 'scale-[1.03] opacity-0')}
        />
      ) : (
        <div className="flex h-full items-center justify-center bg-[radial-gradient(120%_90%_at_30%_15%,var(--color-surface)_0%,var(--color-panel)_70%)] p-[12%]">
          <img
            src={`usecases/tags/${id}.png`}
            alt={alt}
            loading="lazy"
            decoding="async"
            className="max-h-full max-w-full -rotate-2 rounded-[3px] shadow-[0_1px_2px_rgba(0,0,0,0.08),0_22px_48px_rgba(0,0,0,0.16)]"
          />
        </div>
      )}
    </div>
  )
}

function StepCard({ index, name, hint, onOpen, delay }: { index: number; name: string; hint: string; onOpen: () => void; delay: number }) {
  const [hover, setHover] = useState(false)
  return (
    <li
      className={cx(
        'enter sm:col-span-6 md:col-span-4 lg:col-span-1',
        index === 3 && 'md:col-start-3 lg:col-start-auto',
        index === 4 && 'sm:col-start-4 md:col-start-auto',
      )}
      style={d(delay)}
    >
      <button
        type="button"
        aria-label={`${name}, ${s.home.stepOpen}`}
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
        <span className="mt-1 block text-[13px] leading-snug text-sub max-md:hidden">{hint}</span>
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

// ---- the picture on the intro page: what actually comes out of the printer ---------------------
// An A4 page with four fold-over tags (front on top, back printed upside down below the fold line),
// trim marks in the margins and a second page behind it. Sizes are in mm, like the real layout:
// 90×60 tags, 10mm margins, 4mm gaps.
const PAGE = { w: 210, h: 297 }
const TAG = { w: 90, h: 60 }
const GAP = 4
const COLS = [13, 13 + TAG.w + GAP] // left edge of each column
const ROWS = [26.5, 26.5 + TAG.h * 2 + GAP] // top edge of each row (a tag is two faces tall)
const at = (x: number, y: number, w: number, h: number): CSSProperties => ({
  left: `${(x / PAGE.w) * 100}%`,
  top: `${(y / PAGE.h) * 100}%`,
  width: `${(w / PAGE.w) * 100}%`,
  height: `${(h / PAGE.h) * 100}%`,
})

function SheetDrawing() {
  const people = s.data.sampleRows.slice(1, 9)
  return (
    <div
      style={d(240)}
      className="enter group/sheet hidden flex-col items-center rounded-3xl bg-[linear-gradient(165deg,var(--color-panel)_0%,color-mix(in_srgb,var(--color-panel)_45%,var(--color-surface))_100%)] px-10 pt-10 pb-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] lg:flex dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
      aria-hidden
    >
      <div className="relative w-[320px]">
        {/* page 2 peeking out from behind */}
        <div className="absolute inset-0 origin-bottom-left translate-x-3 rotate-[4deg] transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover/sheet:translate-x-6 group-hover/sheet:rotate-[7deg]">
          <PrintedPage people={people.slice(4, 8)} />
        </div>
        <div className="relative transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover/sheet:-rotate-1">
          <PrintedPage people={people.slice(0, 4)} />
        </div>
      </div>
      {/* what the marks on the page mean */}
      <div className="mt-7 flex items-center gap-5 text-[12px] text-sub">
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-[1.5px] border-muted" />
          {s.layout.cutMarks}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-[1.5px] border-dashed border-accent" />
          {s.spec.foldLine}
        </span>
      </div>
    </div>
  )
}

function PrintedPage({ people }: { people: string[][] }) {
  const edgesX = COLS.flatMap((x) => [x, x + TAG.w])
  const edgesY = ROWS.flatMap((y) => [y, y + TAG.h * 2])
  const folds = ROWS.map((y) => y + TAG.h)
  const top = ROWS[0]
  const bottom = ROWS[1] + TAG.h * 2
  const left = COLS[0]
  const right = COLS[1] + TAG.w
  return (
    <div className="relative aspect-[210/297] w-full bg-paper shadow-[0_1px_2px_rgba(0,0,0,0.06),0_12px_32px_rgba(0,0,0,0.12)]">
      {people.map((row, i) => (
        <div key={i} className="absolute" style={at(COLS[i % 2], ROWS[Math.floor(i / 2)], TAG.w, TAG.h * 2)}>
          <FoldTag org={row[0]} name={row[1]} title={row[2]} />
        </div>
      ))}
      {/* trim marks in the margins, and a short dashed mark where each tag folds */}
      <svg viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} className="pointer-events-none absolute inset-0 h-full w-full">
        <g stroke="#8B95A1" strokeWidth="0.35">
          {edgesX.map((x, i) => (
            <g key={'x' + i}>
              <line x1={x} y1={top - 9} x2={x} y2={top - 3} />
              <line x1={x} y1={bottom + 3} x2={x} y2={bottom + 9} />
            </g>
          ))}
          {edgesY.map((y, i) => (
            <g key={'y' + i}>
              <line x1={left - 9} y1={y} x2={left - 3} y2={y} />
              <line x1={right + 3} y1={y} x2={right + 9} y2={y} />
            </g>
          ))}
        </g>
        <g stroke="#3182F6" strokeWidth="0.35" strokeDasharray="1.2 1">
          {folds.map((y, i) => (
            <g key={'f' + i}>
              <line x1={left - 9} y1={y} x2={left - 3} y2={y} />
              <line x1={right + 3} y1={y} x2={right + 9} y2={y} />
            </g>
          ))}
        </g>
      </svg>
    </div>
  )
}

/**
 * one fold-over tag as printed, in the "team colour" design (src/model/cleanTemplates.ts):
 * the front, the fold line, and the back upside down (it reads the right way once folded)
 */
function FoldTag({ org, name, title }: { org: string; name: string; title: string }) {
  const { main, accent } = DEFAULT_BRAND
  return (
    <div className="flex h-full flex-col outline outline-[0.5px] outline-[#D1D6DB]">
      <div className="relative flex flex-1 flex-col overflow-hidden bg-paper">
        <div className="relative flex-[64] overflow-hidden px-[9px] pt-[7px]" style={{ background: main }}>
          {/* two stripes running off the top-right corner */}
          <span className="absolute top-[2px] -right-[30px] h-[3px] w-[90px] -rotate-[32deg]" style={{ background: accent }} />
          <span className="absolute top-[10px] -right-[28px] h-[1.5px] w-[90px] -rotate-[32deg] bg-white/35" />
          <span className="block text-[5px] font-semibold tracking-[0.16em] text-white/90">{s.tpl.event}</span>
          <span className="mt-[5px] block text-[21px] leading-none font-black tracking-[-0.02em] text-white">{title}</span>
        </div>
        <div className="flex flex-[36] flex-col justify-center px-[9px]">
          <span className="max-w-full truncate text-[12px] leading-tight font-extrabold tracking-[-0.02em] text-paper-ink">{name}</span>
          <span className="max-w-full truncate text-[6px] text-paper-sub">{org}</span>
        </div>
      </div>
      <div className="border-t border-dashed border-[#3182F6]/60" />
      <div className="relative flex flex-1 rotate-180 flex-col items-start justify-center overflow-hidden bg-paper px-[9px]">
        <span className="absolute inset-x-0 top-0 h-[5px]" style={{ background: main }} />
        <span className="text-[7px] font-bold text-paper-ink">{s.tpl.event}</span>
        <span className="mt-[3px] max-w-full truncate text-[12px] leading-tight font-bold tracking-[-0.02em] text-paper-ink">{name}</span>
        <span className="max-w-full truncate text-[6px] text-paper-sub">{org}</span>
      </div>
    </div>
  )
}
