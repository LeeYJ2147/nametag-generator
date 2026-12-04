import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check as CheckIcon, ChevronLeft, ChevronRight, FilePlus2, FolderOpen, Lock, Moon, MoreHorizontal, Redo2, Sun, Undo2 } from 'lucide-react'
import { s, useLang } from './i18n'
import { smoothly } from './lib/transition'
import { useStore, restoreAutosave, startAutosave, type Step } from './store/useStore'
import { Button, IconButton, Modal, Switch, Tip, cx } from './components/ui'
import { newProject } from './model/defaults'
import { FILE_EXT, openProjectFile, saveProjectFile } from './lib/projectFile'
import { useKey } from './lib/hooks'
import { DataStep } from './steps/DataStep'
import { SpecStep } from './steps/SpecStep'
import { DesignStep } from './steps/design/DesignStep'
import { LayoutStep } from './steps/LayoutStep'
import { OutputStep } from './steps/OutputStep'
import { pickFiles } from './components/ui'
import { Home, Logo } from './steps/Home'
import { Tutorial } from './components/Tutorial'
import { ThemeToggle, useThemeClass } from './components/ThemeToggle'

export default function App() {
  const step = useStore((st) => st.ui.step)
  const home = useStore((st) => st.ui.home)
  useThemeClass()
  const notice = useStore((st) => st.ui.notice)
  const setUI = useStore((st) => st.setUI)

  useEffect(() => {
    let stop: (() => void) | undefined
    restoreAutosave().then((ok) => {
      // the intro page offers "continue" itself, so only say so when already working
      if (ok && !useStore.getState().ui.home && useStore.getState().project.data.rows.length + useStore.getState().project.faces[0].elements.length > 0)
        setUI({ notice: s.app.restored })
      stop = startAutosave()
    })
    return () => stop?.()
  }, [setUI])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setUI({ notice: null }), 3500)
    return () => clearTimeout(t)
  }, [notice, setUI])

  useKey(
    (e) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) useStore.getState().redo()
        else useStore.getState().undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        useStore.getState().redo()
      }
    },
    [],
  )

  const Body = [DataStep, SpecStep, DesignStep, LayoutStep, OutputStep][step]
  // a language change redraws everything with the new words (the store, and so the work, stays as it is)
  const lang = useLang()

  return (
    <div key={lang} className="flex h-full flex-col">
      {home ? (
        <Home />
      ) : (
        <>
          <TopBar />
          <main className="min-h-0 flex-1">
            <Body />
          </main>
        </>
      )}
      <Tutorial />
      {notice && (
        <div className="rise fixed bottom-8 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-[14px] text-surface shadow-lg">{notice}</div>
      )}
    </div>
  )
}

/** move to a step, unlocking it */
export function goStep(step: Step) {
  const { setUI, mutate, project } = useStore.getState()
  if (step > project.progress) mutate((p) => void (p.progress = step), { history: false })
  setUI({ step, selected: [], panImage: false, preview: false })
}

function TopBar() {
  const name = useStore((st) => st.project.name)
  const canUndo = useStore((st) => st.past.length > 0)
  const canRedo = useStore((st) => st.future.length > 0)
  const { mutate, undo, redo } = useStore.getState()
  const [saving, setSaving] = useState(false)

  // three columns: the steps always sit in the middle, the project name gives way when the window is narrow
  return (
    <header className="grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-line bg-surface px-3 max-sm:gap-1 max-sm:px-1.5 lg:px-4">
      <div className="flex min-w-0 items-center gap-1.5">
        <Tip label={s.app.home} side="bottom">
          <button type="button" aria-label={s.app.home} className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-panel" onClick={() => smoothly(() => useStore.getState().setUI({ home: true, selected: [], preview: false }))}>
            <Logo size={32} />
          </button>
        </Tip>
        <input
          title={s.app.projectName}
          className="h-9 w-full max-w-56 min-w-0 truncate rounded-lg px-2 text-[15px] font-semibold outline-none hover:bg-panel focus:bg-panel max-sm:hidden"
          value={name}
          onChange={(e) => mutate((p) => void (p.name = e.target.value), { coalesce: 'name' })}
          aria-label={s.app.projectName}
        />
      </div>
      <div className="flex items-center">
        <BackButton />
        <Stepper />
        <NextButton />
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1">
        <span className="flex items-center gap-1 max-sm:hidden">
          <IconButton label={`${s.app.undo} (Ctrl+Z)`} disabled={!canUndo} onClick={undo}>
            <Undo2 size={18} />
          </IconButton>
          <IconButton label={`${s.app.redo} (Ctrl+Y)`} disabled={!canRedo} onClick={redo}>
            <Redo2 size={18} />
          </IconButton>
          <span className="mx-1 h-5 w-px bg-line" />
        </span>
        {/* wide window: everything in a row; narrow: light/dark, new and open go into "more".
            The how-to tour lives on the intro page only: each work screen explains itself where it is used. */}
        <span className="hidden items-center gap-1 xl:flex">
          <ThemeToggle />
          <IconButton label={s.app.new} onClick={newFile}>
            <FilePlus2 size={18} />
          </IconButton>
          <IconButton label={s.app.open} onClick={openFile}>
            <FolderOpen size={18} />
          </IconButton>
        </span>
        <MoreMenu />
        <Button size="sm" variant="soft" className="ml-1 shrink-0" onClick={() => setSaving(true)}>
          {s.app.save}
        </Button>
      </div>
      {saving && <SaveDialog onClose={() => setSaving(false)} />}
    </header>
  )
}

function newFile() {
  if (confirm(s.app.newConfirm)) useStore.getState().load(newProject())
}

async function openFile() {
  const [f] = await pickFiles(`${FILE_EXT},.json`)
  if (!f) return
  try {
    useStore.getState().load(await openProjectFile(f))
  } catch {
    alert(s.app.openFailed)
  }
}

/** narrow windows: the less-used header buttons in one small menu */
function MoreMenu() {
  const theme = useStore((st) => st.ui.theme)
  const setUI = useStore((st) => st.setUI)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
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
  const pick = (fn: () => void) => () => {
    setOpen(false)
    fn()
  }
  const canUndo = useStore((st) => st.past.length > 0)
  const canRedo = useStore((st) => st.future.length > 0)
  // on a phone, undo and redo live here too (the header has no room for them)
  const phone = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 639px)').matches
  const items: [ReactNode, string, () => void, boolean?][] = [
    ...(phone
      ? ([
          [<Undo2 key="u" size={16} />, s.app.undo, () => useStore.getState().undo(), !canUndo],
          [<Redo2 key="r" size={16} />, s.app.redo, () => useStore.getState().redo(), !canRedo],
        ] as [ReactNode, string, () => void, boolean][])
      : []),
    [theme === 'dark' ? <Sun key="t" size={16} /> : <Moon key="t" size={16} />, theme === 'dark' ? s.app.toLight : s.app.toDark, () => setUI({ theme: theme === 'dark' ? 'light' : 'dark' })],
    [<FilePlus2 key="n" size={16} />, s.app.new, newFile],
    [<FolderOpen key="o" size={16} />, s.app.open, () => void openFile()],
  ]
  return (
    <div ref={ref} className="relative xl:hidden">
      <IconButton label={s.app.more} active={open} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={18} />
      </IconButton>
      {open && (
        <div role="menu" className="absolute top-full right-0 z-40 mt-1.5 w-52 rounded-xl border border-line bg-surface p-1 shadow-[0_8px_28px_rgba(0,0,0,0.14)]">
          {items.map(([icon, label, fn, off]) => (
            <button key={label} type="button" role="menuitem" disabled={off} onClick={pick(fn)} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[14px] text-ink hover:bg-panel disabled:opacity-40">
              <span className="text-sub">{icon}</span>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Stepper() {
  const step = useStore((st) => st.ui.step)
  const progress = useStore((st) => st.project.progress)
  return (
    <div className="group/steps relative flex items-center">
      {/* narrow window: just dots, like a photo carousel; the full steps open over them on hover */}
      <div aria-hidden className="flex h-9 items-center gap-1.5 rounded-full bg-panel px-3.5 transition-opacity duration-200 group-focus-within/steps:opacity-0 group-hover/steps:opacity-0 lg:hidden">
        {s.app.steps.map((label, i) => (
          <span key={label} className={cx('h-1.5 rounded-full transition-all duration-300', i === step ? 'w-5 bg-accent' : i < step ? 'w-1.5 bg-accent' : i <= progress ? 'w-1.5 bg-accent/35' : 'w-1.5 bg-line-strong')} />
        ))}
      </div>
      <div
        className={cx(
          'transition-all duration-200',
          'max-lg:pointer-events-none max-lg:absolute max-lg:top-1/2 max-lg:left-1/2 max-lg:z-30 max-lg:-translate-x-1/2 max-lg:-translate-y-1/2 max-lg:scale-90 max-lg:opacity-0 max-lg:shadow-[0_8px_28px_rgba(0,0,0,0.16)] max-lg:rounded-full',
          'max-lg:group-hover/steps:pointer-events-auto max-lg:group-hover/steps:scale-100 max-lg:group-hover/steps:opacity-100',
          'max-lg:group-focus-within/steps:pointer-events-auto max-lg:group-focus-within/steps:scale-100 max-lg:group-focus-within/steps:opacity-100',
        )}
      >
        <Steps step={step} progress={progress} />
      </div>
    </div>
  )
}

const SWEEP = 170 // ms for the blue fill to cross one join

/** the steps on one rounded track. The blue fill runs up to the current step and sweeps join by join
 *  when the step changes (forward it grows to the right, back it drains to the left).
 *  Only the current step shows its name; the others open to show theirs when pointed at. */
function Steps({ step, progress }: { step: number; progress: number }) {
  // remember where we came from, to time the sweep
  const [trail, setTrail] = useState({ from: step, to: step })
  if (trail.to !== step) setTrail({ from: trail.to, to: step })
  const from = trail.from
  const forward = step >= from
  /** when the fill reaches join i (between step i-1 and i) */
  const joinDelay = (i: number) => (forward ? (i > from && i <= step ? (i - from - 1) * SWEEP : 0) : i > step && i <= from ? (from - i) * SWEEP : 0)
  /** when step i takes its new colour: as the fill arrives (forward) or leaves (back) */
  const nodeDelay = (i: number) => (forward ? (i > from && i <= step ? (i - from) * SWEEP : 0) : i >= step && i <= from ? (from - i) * SWEEP : 0)

  return (
    <nav className="flex items-center rounded-full bg-panel p-1" aria-label={s.app.stepsLabel}>
      {s.app.steps.map((label, i) => {
        const current = i === step
        const open = i <= progress
        const before = i < step
        const finished = i < progress
        const delay = { transitionDelay: `${nodeDelay(i)}ms` }
        const circle = (
          <span
            style={delay}
            className={cx(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums transition-colors duration-300',
              current ? 'bg-white text-accent' : before ? 'bg-accent text-white' : open ? 'bg-accent-soft text-accent' : 'bg-surface text-faint',
            )}
          >
            {!open ? <Lock size={11} strokeWidth={2.5} /> : finished && !current ? <CheckIcon size={14} strokeWidth={3} /> : i + 1}
          </span>
        )
        return (
          <div key={label} className="flex items-center">
            {i > 0 && (
              <span className="h-[3px] w-4 overflow-hidden rounded-full bg-line-strong xl:w-6">
                <span
                  className="block h-full origin-left bg-accent transition-transform ease-linear"
                  style={{ transform: `scaleX(${i <= step ? 1 : 0})`, transitionDuration: `${SWEEP}ms`, transitionDelay: `${joinDelay(i)}ms` }}
                />
              </span>
            )}
            {/* one element whether locked or open, so a step that just unlocked changes smoothly instead of appearing */}
            <Tip steady label={open ? '' : s.app.locked} side="bottom">
              <button
                type="button"
                aria-label={label}
                aria-disabled={!open}
                aria-current={current ? 'step' : undefined}
                onClick={() => open && goStep(i as Step)}
                className={cx(
                  'group flex h-8 items-center rounded-full p-1 whitespace-nowrap transition-all duration-[400ms] ease-[cubic-bezier(.4,0,.2,1)]',
                  current ? 'bg-accent pr-3 text-white' : open ? 'text-ink hover:bg-surface hover:pr-3 focus-visible:bg-surface focus-visible:pr-3' : 'cursor-not-allowed',
                )}
              >
                {circle}
                {/* names open inside the bar: the current one always, the others while pointed at.
                    Sizes change together and without delay, so the bar glides instead of shrinking then growing. */}
                <span
                  className={cx(
                    'overflow-hidden text-[14px] font-medium transition-all duration-[400ms] ease-[cubic-bezier(.4,0,.2,1)]',
                    current
                      ? 'ml-2 w-auto opacity-100'
                      : open
                        ? 'w-0 opacity-0 group-hover:ml-2 group-hover:w-auto group-hover:opacity-100 group-focus-visible:ml-2 group-focus-visible:w-auto group-focus-visible:opacity-100'
                        : 'w-0 opacity-0',
                  )}
                >
                  {label}
                </span>
              </button>
            </Tip>
          </div>
        )
      })}
    </nav>
  )
}

function SaveDialog({ onClose }: { onClose: () => void }) {
  const [withData, setWithData] = useState(true)
  return (
    <Modal
      title={s.app.saveTitle}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{s.app.cancel}</Button>
          <Button
            variant="primary"
            onClick={() => {
              saveProjectFile(useStore.getState().project, withData)
              onClose()
            }}
          >
            {s.app.saveButton}
          </Button>
        </>
      }
    >
      <p className="mb-4 text-[14px] text-sub">{s.app.saveIntro}</p>
      <Switch checked={withData} onChange={setWithData} label={s.app.saveWithData} info={s.app.saveWithDataHint} />
    </Modal>
  )
}

// < and > stay small round buttons beside the steps; hovering one opens it to show its word
const reveal = 'w-0 overflow-hidden text-[14px] font-semibold whitespace-nowrap opacity-0 transition-all duration-300 group-hover:w-auto group-hover:opacity-100 group-focus-visible:w-auto group-focus-visible:opacity-100'

function BackButton() {
  const step = useStore((st) => st.ui.step)
  return (
    // fixed slot, so opening the button never shifts the steps; it opens toward the left
    <span className="relative mr-2 ml-10 h-9 w-9 shrink-0 max-sm:ml-1">
      <button
        type="button"
        aria-label={step > 0 ? s.app.prevTo(s.app.steps[step - 1]) : s.app.prev}
        disabled={step === 0}
        onClick={() => goStep((step - 1) as Step)}
        className="group absolute top-0 right-0 z-10 flex h-9 items-center rounded-full bg-surface px-2 text-sub transition-all duration-300 hover:bg-panel hover:pr-3.5 hover:text-ink focus-visible:pr-3.5 disabled:pointer-events-none disabled:opacity-30"
      >
        <ChevronLeft size={20} className="shrink-0" />
        <span className={cx(reveal, 'group-hover:ml-0.5')}>{s.app.prev}</span>
      </button>
    </span>
  )
}

function NextButton() {
  const step = useStore((st) => st.ui.step)
  const hasData = useStore((st) => st.project.data.rows.length > 0)
  if (step >= 4) return <span className="mr-14 ml-2 w-9 shrink-0 max-sm:mr-2" />
  const next = (step + 1) as Step
  // first step with no list yet: a plain worded button, since it means "go on without a list"
  if (step === 0 && !hasData) {
    return (
      <Button onClick={() => goStep(next)} className="mr-6 ml-2 h-9 rounded-full whitespace-nowrap">
        {s.app.skipList} <ChevronRight size={16} />
      </Button>
    )
  }
  return (
    // fixed slot like the back button; this one opens toward the right
    <span className="relative mr-14 ml-2 h-9 w-9 shrink-0 max-sm:mr-2">
      <button
        type="button"
        aria-label={s.app.nextTo(s.app.steps[next])}
        onClick={() => goStep(next)}
        className="absolute top-0 left-0 z-10 flex h-9 items-center gap-0.5 rounded-full bg-accent pr-2 pl-4 text-white shadow-[0_4px_14px_rgba(49,130,246,0.3)] transition-colors hover:bg-accent-strong max-sm:pl-2"
      >
        <span className="text-[14px] font-semibold whitespace-nowrap max-sm:hidden">{s.app.next}</span>
        <ChevronRight size={20} className="shrink-0" />
      </button>
    </span>
  )
}
