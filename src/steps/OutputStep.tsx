import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, Check, Field, NumInput, Note, Section, Select, cx } from '../components/ui'
import { PagePreview } from '../components/PagePreview'
import { buildPlan, pageSize } from '../lib/imposition'
import { isStalePart, loadPdfMaker } from '../lib/lazy'
import { checkRows, guideSteps, outputEntries, printOrder, type Warning } from '../lib/output'
import { downloadBlob } from '../lib/projectFile'
import { useNarrow, usePreload } from '../lib/hooks'
import { SPONSOR_URL } from '../config'
import { Heart } from 'lucide-react'

export function OutputStep() {
  // fetch the PDF maker while this page opens, so a later site update cannot break the button
  useEffect(() => void loadPdfMaker().catch(() => {}), [])
  return (
    <div className="flex h-full max-md:flex-col max-md:overflow-y-auto">
      <aside className="flex w-80 shrink-0 flex-col border-r border-line bg-surface max-md:order-3 max-md:h-[70vh] max-md:w-full max-md:border-t max-md:border-r-0">
        <Who />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col bg-panel max-md:order-2 max-md:h-[60vh] max-md:flex-none">
        <Pages />
      </div>
      <aside className="scroll-thin w-80 shrink-0 overflow-auto border-l border-line bg-surface max-md:order-1 max-md:w-full max-md:overflow-visible max-md:border-b max-md:border-l-0">
        <Actions />
        <Checks />
      </aside>
    </div>
  )
}

function Who() {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const { data, output } = project
  const excluded = new Set(output.excluded)
  const cols = data.columns.slice(0, 3)
  const order = useMemo(() => printOrder(project), [project])
  return (
    <>
      <Section title={s.output.who}>
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Field label={s.output.sort}>
            <Select
              value={output.sortBy ?? ''}
              onChange={(v) => mutate((p) => void (p.output.sortBy = v || null))}
              options={[{ value: '', label: s.output.sortNone }, ...data.columns.map((c) => ({ value: c, label: c }))]}
            />
          </Field>
          <Check checked={output.sortDesc} onChange={(v) => mutate((p) => void (p.output.sortDesc = v))} label={s.output.desc} />
        </div>
        <Field label={s.output.blanks} info={s.output.blanksHint}>
          <NumInput value={output.blanks} min={0} max={500} precision={0} onChange={(v) => mutate((p) => void (p.output.blanks = v))} />
        </Field>
        {data.rows.length > 0 && (
          <div className="flex gap-1.5">
            <Button size="sm" onClick={() => mutate((p) => void (p.output.excluded = []))}>
              {s.output.all}
            </Button>
            <Button size="sm" onClick={() => mutate((p) => void (p.output.excluded = p.data.rows.map((_, i) => i)))}>
              {s.output.nonePick}
            </Button>
          </div>
        )}
      </Section>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-[13px]">
          <tbody>
            {order.map((i) => (
              <tr
                key={i}
                className={cx('cursor-pointer border-b border-line hover:bg-panel', excluded.has(i) && 'text-faint')}
                onClick={() =>
                  mutate((p) => {
                    const set = new Set(p.output.excluded)
                    if (set.has(i)) set.delete(i)
                    else set.add(i)
                    p.output.excluded = [...set].sort((a, b) => a - b)
                  })
                }
              >
                <td className="w-9 py-2 pl-5">
                  <input type="checkbox" readOnly checked={!excluded.has(i)} className="pointer-events-none h-4 w-4 accent-accent" />
                </td>
                <td className="w-8 text-muted tabular-nums">{i + 1}</td>
                {cols.map((c) => (
                  <td key={c} className="max-w-28 truncate py-1.5 pr-2">
                    {data.rows[i][c]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function usePlanInfo() {
  const project = useStore((st) => st.project)
  const plan = useMemo(() => buildPlan(project.spec, project.sheet), [project.spec, project.sheet])
  const entries = useMemo(() => outputEntries(project), [project])
  const per = plan.front.length
  const sheets = per ? Math.ceil(entries.length / per) : 0
  return { project, plan, entries, per, sheets, pages: sheets * (plan.back ? 2 : 1) + (project.sheet.guidePage ? 1 : 0) }
}

function Pages() {
  const { project, plan, entries, per, sheets, pages } = usePlanInfo()
  const [page, setPage] = useState(0)
  const p = Math.min(page, Math.max(0, sheets - 1))
  const chunk = useMemo(() => entries.slice(p * per, (p + 1) * per).map((e) => e.row), [entries, p, per])
  usePreload(project, project.faces, chunk)
  const narrow = useNarrow()
  const wrap = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ w: 800, h: 700 })
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    setRoom({ w: el.clientWidth, h: el.clientHeight })
    const ro = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // the page(s) fit the panel; a phone shows front and back one under the other
  const paper = pageSize(project.sheet)
  const across = plan.back && !narrow ? 2 : 1
  const byWidth = (room.w - 48 - (across - 1) * 32) / across
  const byHeight = narrow ? Infinity : ((room.h - 48 - (plan.back ? 24 : 0)) * paper.w) / paper.h
  const width = Math.max(120, Math.min(560, byWidth, byHeight))
  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-5">
        <span className="min-w-0 truncate text-[16px] font-bold max-md:text-[14px]">{s.output.total(entries.length, sheets, pages)}</span>
        {sheets > 1 && (
          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" disabled={p === 0} onClick={() => setPage(p - 1)}>
              ◀
            </Button>
            <span className="w-20 text-center text-xs tabular-nums">{s.output.page(p + 1, sheets)}</span>
            <Button size="sm" variant="ghost" disabled={p >= sheets - 1} onClick={() => setPage(p + 1)}>
              ▶
            </Button>
          </div>
        )}
      </div>
      <div ref={wrap} className="min-h-0 flex-1 overflow-auto">
        {!entries.length ? (
          <div className="p-8">
            <Note>{s.output.nothing}</Note>
          </div>
        ) : (
          <div className={cx('flex items-start justify-center', narrow ? 'flex-col items-center gap-5 p-6' : 'gap-8 p-6')}>
            <figure>
              {plan.back && <figcaption className="mb-2 text-xs text-muted">{s.layout.frontPage}</figcaption>}
              <PagePreview project={project} plan={plan} side="front" rows={chunk} width={width} />
            </figure>
            {plan.back && (
              <figure>
                <figcaption className="mb-2 text-xs text-muted">{s.layout.backPage}</figcaption>
                <PagePreview project={project} plan={plan} side="back" rows={chunk} width={width} />
              </figure>
            )}
          </div>
        )}
      </div>
    </>
  )
}

function Actions() {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const { entries } = usePlanInfo()
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  // after the real PDF (not the test page) is made: a quiet thank-you line
  const [made, setMade] = useState(false)

  const run = async (kind: 'pdf' | 'print' | 'test') => {
    setMsg(null)
    setBusy(s.output.working(0, 1))
    try {
      const { buildPdf } = await loadPdfMaker()
      const res = await buildPdf(project, entries.map((e) => e.row), {
        test: kind === 'test',
        onProgress: (d, t) => setBusy(s.output.working(d, t)),
      })
      const blob = new Blob([res.bytes as BlobPart], { type: 'application/pdf' })
      const safe = (project.name || 'nametag').replace(/[\\/:*?"<>|]/g, '_')
      if (kind === 'print') printBlob(blob)
      else downloadBlob(blob, kind === 'test' ? s.output.testFile(safe) : `${safe}.pdf`)
      setMsg({ tone: 'info', text: s.output.done(res.pages) })
      if (kind !== 'test') setMade(true)
    } catch (e) {
      console.error(e)
      setMsg({ tone: 'error', text: isStalePart(e) ? s.app.updated : `${s.output.failed} ${e instanceof Error ? e.message : ''}` })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Section title={s.output.print}>
        <Button variant="primary" size="lg" className="w-full" disabled={!!busy || !entries.length} onClick={() => run('pdf')}>
          {s.output.pdf}
        </Button>
        <Button className="w-full" disabled={!!busy || !entries.length} onClick={() => run('print')}>
          {s.output.printNow}
        </Button>
        <Note tone="warn">{s.output.printNote}</Note>
        <Check checked={project.sheet.guidePage} onChange={(v) => mutate((p) => void (p.sheet.guidePage = v))} label={s.output.guidePage} />
        {busy ? <Note>{busy}</Note> : msg && <Note tone={msg.tone === 'error' ? 'error' : 'info'}>{msg.text}</Note>}
        {made && !busy && (
          <p className="enter flex items-start gap-2 rounded-xl bg-panel px-3.5 py-3 text-[13px] leading-relaxed text-sub">
            <Heart size={14} className="mt-[3px] shrink-0 fill-[#f04452] text-[#f04452]" />
            <span>
              {s.sponsor.after}{' '}
              <a href={SPONSOR_URL} target="_blank" rel="noopener noreferrer" className="font-semibold whitespace-nowrap text-accent hover:underline">
                {s.sponsor.cta}
              </a>
            </span>
          </p>
        )}
      </Section>
      <Section title={s.output.test} info={s.output.testHint}>
        <Button className="w-full" disabled={!!busy} onClick={() => run('test')}>
          {s.output.test}
        </Button>
      </Section>
      <Section title={s.output.guide} className="max-md:hidden">
        <ol className="list-decimal space-y-1.5 pl-4 text-[13px] leading-relaxed text-sub">
          {/* the scale step is already the warning note above */}
          {guideSteps(project).slice(1).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </Section>
    </>
  )
}

function printBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.src = url
  frame.onload = () => {
    try {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
    } catch {
      window.open(url, '_blank')
    }
  }
  document.body.appendChild(frame)
  setTimeout(() => {
    frame.remove()
    URL.revokeObjectURL(url)
  }, 10 * 60_000)
}

function Checks() {
  const { project, entries } = usePlanInfo()
  const setUI = useStore((st) => st.setUI)
  const [warnings, setWarnings] = useState<Warning[] | null>(null)
  useEffect(() => {
    setWarnings(null)
    let alive = true
    const t = setTimeout(() => {
      checkRows(project, entries.map((e) => e.row)).then((w) => alive && setWarnings(w))
    }, 300)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [project, entries])
  const label: Record<Warning['kind'], string> = {
    overflow: s.output.wOverflow,
    shrunk: s.output.wShrunk,
    photo: s.output.wPhoto,
    qr: s.output.wQr,
    qrEmpty: s.output.wQrEmpty,
    glyph: s.output.wGlyph,
  }
  return (
    <Section title={s.output.check}>
      {!entries.length ? (
        <Note tone="warn">{s.output.nonePicked}</Note>
      ) : warnings === null ? (
        <p className="text-[13px] text-muted">{s.output.checking}</p>
      ) : !warnings.length ? (
        <p className="flex items-center gap-1.5 text-[14px] font-medium text-ok">✓ {s.output.allGood}</p>
      ) : (
        <ul className="max-h-96 space-y-1.5 overflow-auto text-[13px]">
          {warnings.slice(0, 300).map((w, i) => {
            const all = w.row < 0
            const src = all ? undefined : entries[w.row]?.src
            const who = all ? s.output.allRows : src === null || src === undefined ? s.output.blankRow : `${src + 1}.`
            return (
              <li key={i} className="flex items-start gap-2 rounded-xl bg-panel px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className={cx('font-medium', w.kind === 'shrunk' ? 'text-warn' : 'text-danger')}>{label[w.kind]}</span>
                  <span className="block truncate text-muted">
                    {who} {w.element}
                    {w.detail ? ` · ${w.detail}` : ''}
                  </span>
                </span>
                {w.at ? (
                  <Button size="sm" variant="ghost" onClick={() => setUI({ step: 2, faceIndex: w.at!.face, selected: [w.at!.id], preview: false })}>
                    {s.output.show}
                  </Button>
                ) : (
                  src !== null &&
                  src !== undefined && (
                    <Button size="sm" variant="ghost" onClick={() => setUI({ step: 2, previewRow: src, selected: [] })}>
                      {s.output.show}
                    </Button>
                  )
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}
