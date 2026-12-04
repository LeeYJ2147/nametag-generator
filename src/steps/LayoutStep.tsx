import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, Check, Field, NumInput, Note, Section, Segmented, Select, TextInput, cx } from '../components/ui'
import { PagePreview } from '../components/PagePreview'
import { PAPER_PRESETS } from '../model/presets'
import { uid } from '../model/defaults'
import type { CutMarks, LayoutMode, SheetSpec } from '../model/types'
import { buildPlan, buildUnit, countOptions, effectiveSheet, fitOptions, footprint, gridCells, layoutWarnings, pageSize } from '../lib/imposition'
import { rowsForOutput } from '../lib/output'
import { usePreload } from '../lib/hooks'
import { resizeTag } from './SpecStep'

const LAYOUT_PRESETS = 'nametag-layout-presets'
interface LayoutPreset {
  id: string
  name: string
  sheet: SheetSpec
  tagW: number
  tagH: number
}
const loadPresets = (): LayoutPreset[] => {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_PRESETS) ?? '[]')
  } catch {
    return []
  }
}

export function LayoutStep() {
  const project = useStore((st) => st.project)
  const { sheet, spec } = project
  const mutate = useStore((st) => st.mutate)
  const set = (fn: (sh: SheetSpec) => void, key?: string) => mutate((p) => fn(p.sheet), key ? { coalesce: `sheet-${key}` } : undefined)
  const plan = useMemo(() => buildPlan(spec, sheet), [spec, sheet])
  const unit = useMemo(() => buildUnit(spec, 0), [spec])
  const fits = fitOptions(sheet, unit)
  const rows = useMemo(() => rowsForOutput(project), [project])
  const perPage = plan.front.length
  const sheets = perPage ? Math.ceil(rows.length / perPage) : 0
  const warn = layoutWarnings(plan)

  const setMode = (mode: LayoutMode) =>
    set((sh) => {
      if (mode === 'manual' && !sh.cells.length) sh.cells = gridCells(effectiveSheet(spec, sh), unit).map((c) => ({ x: round(c.x), y: round(c.y) }))
      if (mode === 'count' && sh.mode === 'size') {
        const e = effectiveSheet(spec, sh)
        sh.cols = e.cols
        sh.rows = e.rows
      }
      sh.mode = mode
    })

  return (
    <div className="flex h-full">
      <aside className="w-96 shrink-0 overflow-auto border-r border-line">
        <Section title={s.layout.paper}>
          <Field label={s.layout.paperSize}>
            <Select
              value={sheet.paperId}
              onChange={(id) =>
                set((sh) => {
                  const pr = PAPER_PRESETS.find((x) => x.id === id)!
                  sh.paperId = id
                  if (id !== 'custom') {
                    sh.paperW = pr.width
                    sh.paperH = pr.height
                  }
                  sh.cells = []
                })
              }
              options={PAPER_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
            />
          </Field>
          {sheet.paperId === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <Field label={s.spec.width}>
                <NumInput value={sheet.paperW} min={50} max={1000} unit="mm" onChange={(v) => set((sh) => void (sh.paperW = v))} />
              </Field>
              <Field label={s.spec.height}>
                <NumInput value={sheet.paperH} min={50} max={1500} unit="mm" onChange={(v) => set((sh) => void (sh.paperH = v))} />
              </Field>
            </div>
          )}
          <Field label={s.layout.orientation}>
            <Segmented
              className="w-full"
              value={sheet.landscape ? 'l' : 'p'}
              onChange={(v) =>
                set((sh) => {
                  sh.landscape = v === 'l'
                  sh.cells = []
                  if (sh.mode === 'manual') sh.mode = 'size'
                })
              }
              options={[
                { value: 'p', label: s.layout.portrait },
                { value: 'l', label: s.layout.landscape },
              ]}
            />
          </Field>
          <MarginFields sheet={sheet} set={set} />
          <div>
            <span className="mb-1 block text-xs text-muted">{s.layout.gap}</span>
            <div className="grid grid-cols-2 gap-2">
              <NumInput value={sheet.gapX} min={0} max={50} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.gapX = v), 'gx')} />
              <NumInput value={sheet.gapY} min={0} max={50} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.gapY = v), 'gy')} />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-muted">{s.layout.gapHint}</p>
          </div>
        </Section>

        <Section title={s.layout.mode}>
          <Segmented
            className="w-full"
            value={sheet.mode}
            onChange={setMode}
            options={[
              { value: 'size', label: s.layout.modeSize },
              { value: 'count', label: s.layout.modeCount },
              { value: 'manual', label: s.layout.modeManual },
            ]}
          />
          <p className="text-[11px] leading-snug text-muted">
            {sheet.mode === 'size' ? s.layout.modeSizeHint : sheet.mode === 'count' ? s.layout.modeCountHint : s.layout.modeManualHint}
          </p>

          {sheet.mode === 'size' && (
            <>
              <span className="block text-xs text-muted">{s.layout.options}</span>
              {fits.every((f) => !f.count) && <Note tone="error">{s.layout.noFit}</Note>}
              <div className="grid grid-cols-2 gap-2">
                {fits.map((f) => (
                  <button
                    type="button"
                    key={String(f.rotated)}
                    disabled={!f.count}
                    onClick={() => set((sh) => void (sh.rotateCells = f.rotated))}
                    className={cx(
                      'rounded border px-3 py-2 text-left disabled:opacity-40',
                      sheet.rotateCells === f.rotated ? 'border-accent bg-accent-soft' : 'border-line hover:border-[#c5c9ce]',
                    )}
                  >
                    <GridThumb cols={f.cols} rows={f.rows} cellW={footprint(unit, f.rotated).w} cellH={footprint(unit, f.rotated).h} />
                    <span className="mt-1.5 block font-medium">{s.layout.option(f.cols, f.rows, f.count)}</span>
                    <span className="block text-[11px] text-muted">
                      {f.rotated ? s.layout.rotated : s.layout.notRotated} · {s.layout.usage(Math.round(f.usage * 100))}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {sheet.mode === 'count' && <CountMode />}

          {sheet.mode === 'manual' && (
            <>
              <p className="text-[11px] text-muted">{s.layout.manualHint}</p>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  onClick={() => set((sh) => void (sh.cells = gridCells(effectiveSheet(spec, { ...sh, mode: 'size' }), unit).map((c) => ({ x: round(c.x), y: round(c.y) }))))}
                >
                  {s.layout.manualFromGrid}
                </Button>
                <Button size="sm" onClick={() => set((sh) => void sh.cells.push({ x: sh.margin.left, y: sh.margin.top }))}>
                  + {s.layout.manualAdd}
                </Button>
              </div>
            </>
          )}
        </Section>

        <Section title={s.layout.marks}>
          <Field label={s.layout.cutMarks}>
            <Select
              value={sheet.cutMarks}
              onChange={(v: CutMarks) => set((sh) => void (sh.cutMarks = v))}
              options={[
                { value: 'corners', label: s.layout.cutCorners },
                { value: 'outline', label: s.layout.cutOutline },
                { value: 'both', label: s.layout.cutBoth },
                { value: 'none', label: s.layout.cutNone },
              ]}
            />
          </Field>
          {(spec.connection === 'fold-long' || spec.connection === 'fold-short') && (
            <Check checked={sheet.foldMarks} onChange={(v) => set((sh) => void (sh.foldMarks = v))} label={s.layout.foldMarks} />
          )}
        </Section>

        <details className="border-b border-line">
          <summary className="cursor-pointer px-4 py-3 text-xs font-semibold">{s.layout.advanced}</summary>
          <div className="space-y-3 px-4 pb-4">
            <div>
              <span className="mb-1 block text-xs text-muted">{s.layout.offset}</span>
              <div className="grid grid-cols-2 gap-2">
                <NumInput value={sheet.offsetX} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.offsetX = v), 'ox')} />
                <NumInput value={sheet.offsetY} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.offsetY = v), 'oy')} />
              </div>
              <p className="mt-1 text-[11px] leading-snug text-muted">{s.layout.offsetHint}</p>
            </div>
            {plan.back && (
              <div>
                <span className="mb-1 block text-xs text-muted">{s.layout.backOffset}</span>
                <div className="grid grid-cols-2 gap-2">
                  <NumInput value={sheet.backOffsetX} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.backOffsetX = v), 'bx')} />
                  <NumInput value={sheet.backOffsetY} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.backOffsetY = v), 'by')} />
                </div>
              </div>
            )}
            <Field label={s.layout.dpi} hint={s.layout.dpiHint}>
              <Select
                value={sheet.dpi}
                onChange={(v) => set((sh) => void (sh.dpi = v))}
                options={[150, 200, 300, 400, 600].map((d) => ({ value: d, label: `${d} dpi` }))}
              />
            </Field>
          </div>
        </details>

        <Presets />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-panel">
        <div className="flex h-11 shrink-0 items-center gap-4 border-b border-line bg-white px-4">
          <span className="font-semibold">{s.layout.perPage(perPage)}</span>
          <span className="text-muted">{s.layout.summary(rows.length, sheets, !!plan.back)}</span>
        </div>
        <div className="space-y-2 px-6 pt-4">
          {warn.offPage && <Note tone="error">{s.layout.warnOff}</Note>}
          {warn.overlap && <Note tone="error">{s.layout.warnOverlap}</Note>}
          {!warn.offPage && warn.tight && <Note tone="warn">{s.layout.warnTight}</Note>}
        </div>
        <SheetCanvas rows={rows} />
      </div>
    </div>
  )
}

const round = (v: number) => Math.round(v * 10) / 10

function MarginFields({ sheet, set }: { sheet: SheetSpec; set: (fn: (sh: SheetSpec) => void, key?: string) => void }) {
  const m = sheet.margin
  const all = m.top === m.right && m.top === m.bottom && m.top === m.left
  const [split, setSplit] = useState(!all)
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs text-muted">{s.layout.margin}</span>
        <button type="button" className="text-[11px] text-accent" onClick={() => setSplit(!split)}>
          {split ? s.layout.marginAll : s.layout.marginEach}
        </button>
      </div>
      {split ? (
        <div className="grid grid-cols-4 gap-1.5">
          {(['top', 'right', 'bottom', 'left'] as const).map((k) => (
            <Field key={k} label={s.layout[k]}>
              <NumInput value={m[k]} min={0} max={100} step={0.5} onChange={(v) => set((sh) => void (sh.margin[k] = v), 'm' + k)} />
            </Field>
          ))}
        </div>
      ) : (
        <NumInput
          value={m.top}
          min={0}
          max={100}
          step={0.5}
          unit="mm"
          onChange={(v) => set((sh) => void (sh.margin = { top: v, right: v, bottom: v, left: v }), 'margin')}
        />
      )}
      <p className="mt-1 text-[11px] leading-snug text-muted">{s.layout.marginHint}</p>
    </div>
  )
}

function GridThumb({ cols, rows, cellW, cellH }: { cols: number; rows: number; cellW: number; cellH: number }) {
  if (!cols || !rows) return <div className="h-12" />
  const k = Math.min(64 / (cols * cellW), 48 / (rows * cellH))
  return (
    <svg width={cols * cellW * k + 2} height={rows * cellH * k + 2}>
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (
          <rect key={`${r}-${c}`} x={1 + c * cellW * k} y={1 + r * cellH * k} width={cellW * k - 1} height={cellH * k - 1} fill="#fff" stroke="#6b7178" strokeWidth={0.7} />
        )),
      )}
    </svg>
  )
}

function CountMode() {
  const project = useStore((st) => st.project)
  const { sheet, spec } = project
  const mutate = useStore((st) => st.mutate)
  const [n, setN] = useState(() => Math.max(1, sheet.cols * sheet.rows))
  const opts = countOptions(sheet, spec, n)
  return (
    <>
      <Field label={s.layout.countLabel}>
        <NumInput value={n} min={1} max={60} precision={0} onChange={setN} />
      </Field>
      <div className="space-y-1.5">
        {opts.map((o) => {
          const current = sheet.cols === o.cols && sheet.rows === o.rows && sheet.rotateCells === o.rotated && Math.abs(spec.width - o.tagW) < 0.05
          return (
            <div key={`${o.cols}-${o.rows}-${o.rotated}`} className={cx('flex items-center gap-2 rounded border px-2.5 py-2', current ? 'border-accent bg-accent-soft' : 'border-line')}>
              <GridThumb cols={o.cols} rows={o.rows} cellW={o.rotated ? o.tagH : o.tagW} cellH={o.rotated ? o.tagW : o.tagH} />
              <span className="flex-1 text-xs">
                {s.layout.countOption(o.cols, o.rows, o.tagW, o.tagH)}
                {o.rotated && <span className="block text-[11px] text-muted">{s.layout.rotated}</span>}
              </span>
              <Button
                size="sm"
                disabled={current}
                onClick={() => {
                  if (Math.abs(spec.width - o.tagW) >= 0.05 && !confirm(s.layout.countApplyConfirm(o.tagW, o.tagH))) return
                  mutate((p) => {
                    resizeTag(p, o.tagW, o.tagH, true)
                    p.sheet.cols = o.cols
                    p.sheet.rows = o.rows
                    p.sheet.rotateCells = o.rotated
                    p.sheet.mode = 'count'
                  })
                }}
              >
                {s.layout.countApply}
              </Button>
            </div>
          )
        })}
      </div>
      <div>
        <span className="mb-1 block text-xs text-muted">{s.layout.grid}</span>
        <div className="grid grid-cols-2 gap-2">
          <Field label={s.layout.cols}>
            <NumInput value={sheet.cols} min={1} max={20} precision={0} onChange={(v) => mutate((p) => void (p.sheet.cols = v))} />
          </Field>
          <Field label={s.layout.rows}>
            <NumInput value={sheet.rows} min={1} max={30} precision={0} onChange={(v) => mutate((p) => void (p.sheet.rows = v))} />
          </Field>
        </div>
        <Check checked={sheet.rotateCells} onChange={(v) => mutate((p) => void (p.sheet.rotateCells = v))} label={s.layout.rotate} />
      </div>
    </>
  )
}

function Presets() {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const [list, setList] = useState(loadPresets)
  const [name, setName] = useState<string | null>(null)
  const save = (next: LayoutPreset[]) => {
    setList(next)
    localStorage.setItem(LAYOUT_PRESETS, JSON.stringify(next))
  }
  return (
    <Section title={s.layout.presets}>
      <p className="text-[11px] leading-snug text-muted">{s.layout.presetsHint}</p>
      {list.map((p) => (
        <div key={p.id} className="flex items-center gap-2">
          <button
            type="button"
            className="flex-1 truncate rounded border border-line px-2 py-1.5 text-left hover:border-accent"
            onClick={() =>
              mutate((pr) => {
                pr.sheet = structuredClone(p.sheet)
                if (pr.spec.width !== p.tagW || pr.spec.height !== p.tagH) resizeTag(pr, p.tagW, p.tagH, true)
              })
            }
          >
            {p.name} <span className="text-[11px] text-muted">({p.tagW}×{p.tagH})</span>
          </button>
          <button type="button" className="text-muted hover:text-[#b42318]" aria-label={s.common.delete} onClick={() => save(list.filter((x) => x.id !== p.id))}>
            ✕
          </button>
        </div>
      ))}
      {name === null ? (
        <Button size="sm" variant="ghost" onClick={() => setName('')}>
          + {s.layout.savePreset}
        </Button>
      ) : (
        <div className="flex gap-2">
          <TextInput autoFocus placeholder={s.layout.presetName} value={name} onChange={(e) => setName(e.target.value)} />
          <Button
            variant="primary"
            onClick={() => {
              save([...list, { id: uid(), name: name.trim() || s.layout.presets, sheet: structuredClone(project.sheet), tagW: project.spec.width, tagH: project.spec.height }])
              setName(null)
            }}
          >
            {s.common.apply}
          </Button>
        </div>
      )}
    </Section>
  )
}

function SheetCanvas({ rows }: { rows: ReturnType<typeof rowsForOutput> }) {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const plan = useMemo(() => buildPlan(project.spec, project.sheet), [project.spec, project.sheet])
  const wrap = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [sel, setSel] = useState<number | null>(null)
  const sample = useMemo(() => plan.front.map((_, i) => rows[i] ?? ({} as Record<string, string>)), [plan, rows])
  usePreload(project, project.faces, sample)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const two = !!plan.back
  const page = pageSize(project.sheet)
  const avail = two ? (size.w - 96) / 2 : size.w - 64
  const width = Math.max(200, Math.min(avail, ((size.h - 64) * page.w) / page.h))
  const scale = width / page.w
  const manual = project.sheet.mode === 'manual'
  const drag = useRef<{ i: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)

  return (
    <div ref={wrap} className="min-h-0 flex-1 overflow-auto">
      <div className="flex min-h-full items-start justify-center gap-8 p-6">
        <figure>
          {two && <figcaption className="mb-2 text-xs text-muted">{s.layout.frontPage}</figcaption>}
          <PagePreview project={project} plan={plan} side="front" rows={sample} width={width} showMargins>
            {manual &&
              plan.front.map((slot, i) => (
                <div
                  key={i}
                  className={cx('absolute cursor-move touch-none outline', sel === i ? 'outline-2 outline-accent' : 'outline-1 outline-transparent hover:outline-accent')}
                  style={{ left: slot.rect.x * scale, top: slot.rect.y * scale, width: slot.rect.w * scale, height: slot.rect.h * scale }}
                  onPointerDown={(e) => {
                    setSel(i)
                    const c = project.sheet.cells[i]
                    drag.current = { i, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, moved: false }
                    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current
                    if (!d) return
                    if (!d.moved) {
                      d.moved = true
                      useStore.getState().checkpoint()
                    }
                    const x = Math.round(d.ox + (e.clientX - d.sx) / scale)
                    const y = Math.round(d.oy + (e.clientY - d.sy) / scale)
                    mutate((p) => void (p.sheet.cells[d.i] = { x, y }), { history: false })
                  }}
                  onPointerUp={() => (drag.current = null)}
                />
              ))}
          </PagePreview>
          {manual && sel !== null && sel < project.sheet.cells.length && (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className="text-muted">#{sel + 1}</span>
              <NumInput className="w-24" value={project.sheet.cells[sel].x} unit="mm" step={0.5} onChange={(v) => mutate((p) => void (p.sheet.cells[sel].x = v))} />
              <NumInput className="w-24" value={project.sheet.cells[sel].y} unit="mm" step={0.5} onChange={(v) => mutate((p) => void (p.sheet.cells[sel].y = v))} />
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  mutate((p) => void p.sheet.cells.splice(sel, 1))
                  setSel(null)
                }}
              >
                {s.layout.manualRemove}
              </Button>
            </div>
          )}
        </figure>
        {two && (
          <figure>
            <figcaption className="mb-2 text-xs text-muted">{s.layout.backPage}</figcaption>
            <PagePreview project={project} plan={plan} side="back" rows={sample} width={width} />
          </figure>
        )}
      </div>
    </div>
  )
}
