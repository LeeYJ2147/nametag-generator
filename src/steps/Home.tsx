// Intro page: what the tool does, how it goes, and where to start.
import { ArrowRight, Mail, PlayCircle } from 'lucide-react'
import { s } from '../i18n'
import { useStore, type Step } from '../store/useStore'
import { Button } from '../components/ui'
import { newProject } from '../model/defaults'
import { CONTACT_EMAIL, contactHref } from '../config'
import { goStep } from '../App'

// sample people for the sheet drawing on the right
const PEOPLE: [string, string, string][] = [
  ['기획조정실', '김서연', '실장'],
  ['기획조정실', '이도윤', '주무관'],
  ['디지털혁신과', '박지호', '과장'],
  ['디지털혁신과', '최하은', '사무관'],
  ['대외협력팀', '정민준', '팀장'],
  ['대외협력팀', '강수아', '연구원'],
  ['초청', '윤시우', '위원'],
  ['초청', '남궁하늘', '교수'],
]

export function Home() {
  const project = useStore((st) => st.project)
  const { setUI, load } = useStore.getState()
  const hasWork = project.data.rows.length + project.faces[0].elements.length > 0

  const start = () => {
    setUI({ home: false })
    goStep(0)
  }
  const resume = () => {
    setUI({ home: false })
    goStep(Math.min(project.progress, 4) as Step)
  }
  const startOver = () => {
    if (!confirm(s.app.newConfirm)) return
    load(newProject())
    start()
  }

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-8 lg:px-12">
        <header className="flex h-16 shrink-0 items-center gap-2.5">
          <Logo />
          <span className="text-[16px] font-bold">{s.app.name}</span>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setUI({ tutorial: true })}>
            {s.app.help}
          </Button>
        </header>

        <section className="grid flex-1 items-center gap-14 py-12 lg:grid-cols-[1fr_minmax(0,460px)]">
          <div>
            <h1 className="text-[40px] leading-[1.25] font-bold tracking-[-0.02em] whitespace-pre-line text-ink lg:text-[46px]">{s.home.title}</h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed whitespace-pre-line text-sub">{s.home.lead}</p>
            <div className="mt-9 flex flex-wrap items-center gap-2">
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
              <Button size="lg" variant="ghost" onClick={() => setUI({ tutorial: true })}>
                <PlayCircle size={18} /> {s.home.tutorial}
              </Button>
            </div>
          </div>
          <SheetDrawing />
        </section>

        <section className="border-t border-line py-10">
          <h2 className="mb-5 text-[14px] font-semibold text-muted">{s.home.stepsTitle}</h2>
          <ol className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-5">
            {s.app.steps.map((name, i) => (
              <li key={name} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-panel text-[12px] font-semibold text-sub">{i + 1}</span>
                <span>
                  <span className="block text-[15px] font-semibold">{name}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-sub">{s.app.stepHints[i]}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line py-6 text-[13px] text-muted">
          <Mail size={14} />
          {s.home.contact}
          <a href={contactHref(s.home.contactSubject)} className="font-medium text-sub underline-offset-2 hover:text-accent hover:underline">
            {CONTACT_EMAIL}
          </a>
        </p>
      </div>
    </div>
  )
}

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x="2" y="6" width="28" height="20" rx="5" fill="#3182f6" />
      <rect x="7" y="12" width="12" height="3" rx="1.5" fill="#fff" />
      <rect x="7" y="18" width="8" height="2.4" rx="1.2" fill="#cfe2ff" />
    </svg>
  )
}

/** an A4 sheet of finished tags, drawn plainly */
function SheetDrawing() {
  return (
    <div className="hidden justify-center rounded-3xl bg-panel px-10 py-10 lg:flex" aria-hidden>
      <div className="grid aspect-[210/297] w-[300px] grid-cols-2 content-center gap-2.5 bg-white p-4 shadow-[0_10px_30px_rgba(0,0,0,0.10)]">
        {PEOPLE.map(([org, name, title]) => (
          <div key={name} className="relative flex aspect-[90/60] flex-col items-center justify-center outline outline-1 outline-[#e3e6ea]">
            <span className="text-[7px] text-muted">{org}</span>
            <span className="mt-0.5 text-[15px] leading-tight font-bold text-ink">{name}</span>
            <span className="mt-0.5 text-[7px] text-sub">{title}</span>
            <span className="absolute inset-x-0 top-0 h-1 bg-accent" />
          </div>
        ))}
      </div>
    </div>
  )
}
