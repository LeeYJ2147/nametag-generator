import { useEffect, useState } from 'react'
import { Check as CheckIcon, ChevronLeft, ChevronRight, CircleHelp, FilePlus2, FolderOpen, Lock, Redo2, Undo2 } from 'lucide-react'
import { s } from './i18n'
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

  return (
    <div className="flex h-full flex-col">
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
  const { mutate, undo, redo, load } = useStore.getState()
  const [saving, setSaving] = useState(false)

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Tip label={s.app.home} side="bottom">
          <button type="button" aria-label={s.app.home} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg hover:bg-panel" onClick={() => useStore.getState().setUI({ home: true, selected: [], preview: false })}>
            <Logo size={32} />
          </button>
        </Tip>
        <Tip label={s.app.projectName} side="bottom">
          <input
            className="h-9 w-36 min-w-0 rounded-lg px-2 text-[15px] font-semibold outline-none hover:bg-panel focus:bg-panel lg:w-52"
            value={name}
            onChange={(e) => mutate((p) => void (p.name = e.target.value), { coalesce: 'name' })}
            aria-label={s.app.projectName}
          />
        </Tip>
      </div>
      <div className="mx-auto flex items-center">
        <BackButton />
        <Stepper />
        <NextButton />
      </div>
      <div className="flex items-center gap-1">
        <IconButton label={s.app.help} onClick={() => useStore.getState().setUI({ tutorial: 0 })}>
          <CircleHelp size={18} />
        </IconButton>
        <ThemeToggle />
        <span className="mx-1.5 h-5 w-px bg-line" />
        <IconButton label={`${s.app.undo} (Ctrl+Z)`} disabled={!canUndo} onClick={undo}>
          <Undo2 size={18} />
        </IconButton>
        <IconButton label={`${s.app.redo} (Ctrl+Y)`} disabled={!canRedo} onClick={redo}>
          <Redo2 size={18} />
        </IconButton>
        <span className="mx-1.5 h-5 w-px bg-line" />
        <IconButton
          label={s.app.new}
          onClick={() => {
            if (confirm(s.app.newConfirm)) load(newProject())
          }}
        >
          <FilePlus2 size={18} />
        </IconButton>
        <IconButton
          label={s.app.open}
          onClick={async () => {
            const [f] = await pickFiles(`${FILE_EXT},.json`)
            if (!f) return
            try {
              load(await openProjectFile(f))
            } catch {
              alert(s.app.openFailed)
            }
          }}
        >
          <FolderOpen size={18} />
        </IconButton>
        <Button size="sm" variant="soft" className="ml-1" onClick={() => setSaving(true)}>
          {s.app.save}
        </Button>
      </div>
      {saving && <SaveDialog onClose={() => setSaving(false)} />}
    </header>
  )
}

function Stepper() {
  const step = useStore((st) => st.ui.step)
  const progress = useStore((st) => st.project.progress)
  // one rounded track: the joins fill with blue up to the furthest step reached, so it reads as a single progress bar
  return (
    <nav className="flex items-center rounded-full bg-panel p-1" aria-label={s.app.stepsLabel}>
      {s.app.steps.map((label, i) => {
        const current = i === step
        const open = i <= progress
        const done = open && !current && i < progress
        return (
          <div key={label} className="flex items-center">
            {i > 0 && <span className={cx('h-[3px] w-4 rounded-full transition-colors duration-500 xl:w-6', i <= progress ? 'bg-accent' : 'bg-line-strong')} />}
            <Tip label={open ? s.app.stepHints[i] : s.app.locked} side="bottom">
              <button
                type="button"
                disabled={!open}
                onClick={() => goStep(i as Step)}
                className={cx(
                  'flex h-8 items-center gap-2 rounded-full pl-1 whitespace-nowrap transition-colors',
                  current ? 'bg-ink pr-3 text-surface' : open ? 'pr-1 text-ink hover:bg-panel-2 xl:pr-3' : 'cursor-not-allowed pr-1 text-muted xl:pr-3',
                )}
              >
                <span
                  className={cx(
                    'flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums transition-colors',
                    current ? 'bg-surface text-ink' : done ? 'bg-accent text-white' : open ? 'bg-accent-soft text-accent' : 'bg-surface text-faint',
                  )}
                >
                  {done ? <CheckIcon size={14} strokeWidth={3} /> : !open ? <Lock size={11} strokeWidth={2.5} /> : i + 1}
                </span>
                <span className={cx('text-[14px] font-medium', !current && 'hidden xl:inline')}>{label}</span>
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
const reveal = 'max-w-0 overflow-hidden text-[14px] font-semibold whitespace-nowrap opacity-0 transition-all duration-300 group-hover:max-w-[7em] group-hover:opacity-100 group-focus-visible:max-w-[7em] group-focus-visible:opacity-100'

function BackButton() {
  const step = useStore((st) => st.ui.step)
  return (
    // fixed slot, so opening the button never shifts the steps; it opens toward the left
    <span className="relative mr-2 ml-10 h-9 w-9 shrink-0">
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
  if (step >= 4) return <span className="mr-10 ml-2 w-9 shrink-0" />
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
    <span className="relative mr-10 ml-2 h-9 w-9 shrink-0">
      <button
        type="button"
        aria-label={s.app.nextTo(s.app.steps[next])}
        onClick={() => goStep(next)}
        className="group absolute top-0 left-0 z-10 flex h-9 items-center rounded-full bg-accent px-2 text-white shadow-[0_4px_14px_rgba(49,130,246,0.3)] transition-all duration-300 hover:bg-accent-strong hover:pl-4 focus-visible:pl-4"
      >
        <span className={cx(reveal, 'group-hover:mr-0.5')}>{s.app.next}</span>
        <ChevronRight size={20} className="shrink-0" />
      </button>
    </span>
  )
}
