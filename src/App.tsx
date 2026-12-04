import { useEffect, useState } from 'react'
import { s } from './i18n'
import { useStore, restoreAutosave, startAutosave, type Step } from './store/useStore'
import { Button, Check, FilePick, Modal, cx } from './components/ui'
import { newProject } from './model/defaults'
import { FILE_EXT, openProjectFile, saveProjectFile } from './lib/projectFile'
import { useKey } from './lib/hooks'
import { DataStep } from './steps/DataStep'
import { SpecStep } from './steps/SpecStep'
import { DesignStep } from './steps/design/DesignStep'
import { LayoutStep } from './steps/LayoutStep'
import { OutputStep } from './steps/OutputStep'

export default function App() {
  const step = useStore((st) => st.ui.step)
  const notice = useStore((st) => st.ui.notice)
  const setUI = useStore((st) => st.setUI)

  useEffect(() => {
    let stop: (() => void) | undefined
    restoreAutosave().then((ok) => {
      if (ok && useStore.getState().project.data.rows.length + useStore.getState().project.faces[0].elements.length > 0)
        setUI({ notice: s.app.restored })
      stop = startAutosave()
    })
    return () => stop?.()
  }, [setUI])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setUI({ notice: null }), 4000)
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
      <TopBar />
      <main className="min-h-0 flex-1">
        <Body />
      </main>
      <Footer />
      {notice && (
        <div className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded bg-ink px-4 py-2 text-white shadow-lg">{notice}</div>
      )}
    </div>
  )
}

function TopBar() {
  const name = useStore((st) => st.project.name)
  const step = useStore((st) => st.ui.step)
  const canUndo = useStore((st) => st.past.length > 0)
  const canRedo = useStore((st) => st.future.length > 0)
  const { mutate, setUI, undo, redo, load } = useStore.getState()
  const [saving, setSaving] = useState(false)

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-3">
      <div className="flex items-center gap-2">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
          <rect x="3" y="7" width="26" height="18" rx="3" fill="#1c1f23" />
          <rect x="7" y="12" width="12" height="2.5" rx="1" fill="#fff" />
          <rect x="7" y="17" width="8" height="2" rx="1" fill="#9ca3af" />
        </svg>
        <span className="hidden font-semibold whitespace-nowrap lg:inline">{s.app.name}</span>
      </div>
      <input
        className="h-8 w-32 min-w-0 rounded border lg:w-48 border-transparent px-2 hover:border-line focus:border-accent focus:outline-none"
        value={name}
        onChange={(e) => mutate((p) => void (p.name = e.target.value), { coalesce: 'name' })}
        aria-label={s.app.projectName}
      />
      <nav className="mx-auto flex items-center">
        {s.app.steps.map((label, i) => (
          <button
            key={label}
            type="button"
            title={s.app.stepHints[i]}
            onClick={() => setUI({ step: i as Step, selected: [] })}
            className={cx(
              'flex h-12 items-center gap-2 border-b-2 px-2 whitespace-nowrap xl:px-3',
              i === step ? 'border-ink font-semibold' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <span
              className={cx(
                'flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums',
                i === step ? 'bg-ink text-white' : 'bg-panel text-muted',
              )}
            >
              {i + 1}
            </span>
            {/* on narrow screens only the current step keeps its label */}
            <span className={i === step ? '' : 'hidden xl:inline'}>{label}</span>
          </button>
        ))}
      </nav>
      <div className="flex items-center gap-1 whitespace-nowrap">
        <Button variant="ghost" size="sm" disabled={!canUndo} onClick={undo} title="Ctrl+Z">
          {s.app.undo}
        </Button>
        <Button variant="ghost" size="sm" disabled={!canRedo} onClick={redo} title="Ctrl+Y">
          {s.app.redo}
        </Button>
        <span className="mx-1 h-5 w-px bg-line" />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (confirm(s.app.newConfirm)) load(newProject())
          }}
        >
          {s.app.new}
        </Button>
        <FilePick
          variant="ghost"
          size="sm"
          accept={`${FILE_EXT},.json`}
          onFiles={async ([f]) => {
            try {
              load(await openProjectFile(f))
            } catch {
              alert(s.app.openFailed)
            }
          }}
        >
          {s.app.open}
        </FilePick>
        <Button size="sm" onClick={() => setSaving(true)}>
          {s.app.save}
        </Button>
      </div>
      {saving && <SaveDialog onClose={() => setSaving(false)} />}
    </header>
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
      <Check checked={withData} onChange={setWithData} label={s.app.saveWithData} hint={s.app.saveWithDataHint} />
    </Modal>
  )
}

function Footer() {
  const step = useStore((st) => st.ui.step)
  const setUI = useStore((st) => st.setUI)
  return (
    <footer className="flex h-12 shrink-0 items-center justify-between border-t border-line px-4">
      <Button disabled={step === 0} onClick={() => setUI({ step: (step - 1) as Step, selected: [] })}>
        ← {s.app.prev}
      </Button>
      <span className="text-xs text-muted">{s.app.stepHints[step]}</span>
      <Button variant="primary" disabled={step === 4} onClick={() => setUI({ step: (step + 1) as Step, selected: [] })}>
        {s.app.next} →
      </Button>
    </footer>
  )
}
