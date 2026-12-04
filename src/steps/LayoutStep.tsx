import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CircleAlert, LayoutGrid, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, Field, Group, IconButton, InfoTip, NumInput, Note, Section, Segmented, Select, Switch, TextInput, Tip, cx } from '../components/ui'
import { PagePreview } from '../components/PagePreview'
import { PAPER_PRESETS } from '../model/presets'
import { uid } from '../model/defaults'
import type { CutMarks, LayoutMode, SheetSpec } from '../model/types'
import { buildPlan, buildUnit, countOptions, effectiveSheet, fitOptions, footprint, gridCells, layoutWarnings, pageSize, type Plan } from '../lib/imposition'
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

  const setMode = (mode: LayoutMode) => {
    let restored: { w: number; h: number } | null = null
    mutate((p) => {
      const sh = p.sheet
      // automatic works from the tag's own size: undo the size "count" mode picked
      if (mode === 'size' && sh.countResize) {
        const r = sh.countResize
        if (near(p.spec.width, r.toW) && near(p.spec.height, r.toH)) {
          resizeTag(p, r.fromW, r.fromH, true)
          restored = { w: r.fromW, h: r.fromH }
        }
        delete sh.countResize
      }
      if (mode === 'manual' && !sh.cells.length) sh.cells = gridCells(effectiveSheet(spec, sh), unit).map((c) => ({ x: round(c.x), y: round(c.y) }))
      if (mode === 'count' && sh.mode === 'size') {
        const e = effectiveSheet(spec, sh)
        sh.cols = e.cols
        sh.rows = e.rows
      }
      sh.mode = mode
    })
    const r = restored as { w: number; h: number } | null
    if (r) useStore.getState().setUI({ notice: s.layout.sizeRestored(r.w, r.h) })
  }

  return (
    <div className="flex h-full max-md:flex-col max-md:overflow-y-auto">
      <aside className="scroll-thin w-[380px] shrink-0 overflow-auto border-r border-line bg-surface max-md:order-2 max-md:w-full max-md:overflow-visible max-md:border-r-0">
        <Section title={s.layout.paper}>
          <div className="grid grid-cols-[1fr_auto] gap-2">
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
            <Segmented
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
          </div>
          {sheet.paperId === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <NumInput prefix={s.design.wShort} value={sheet.paperW} min={50} max={1000} unit="mm" onChange={(v) => set((sh) => void (sh.paperW = v))} />
              <NumInput prefix={s.design.hShort} value={sheet.paperH} min={50} max={1500} unit="mm" onChange={(v) => set((sh) => void (sh.paperH = v))} />
            </div>
          )}
          <MarginFields sheet={sheet} set={set} />
          <Field label={s.layout.gap} info={s.layout.gapHint}>
            <div className="grid grid-cols-2 gap-2">
              <NumInput prefix="↔" value={sheet.gapX} min={0} max={50} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.gapX = v), 'gx')} />
              <NumInput prefix="↕" value={sheet.gapY} min={0} max={50} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.gapY = v), 'gy')} />
            </div>
          </Field>
        </Section>

        <Section title={s.layout.mode} className="border-t border-line">
          <Segmented
            className="w-full"
            value={sheet.mode}
            onChange={setMode}
            options={[
              { value: 'size', label: s.layout.modeSize, title: s.layout.modeSizeHint },
              { value: 'count', label: s.layout.modeCount, title: s.layout.modeCountHint },
              { value: 'manual', label: s.layout.modeManual, title: s.layout.modeManualHint },
            ]}
          />

          {sheet.mode === 'size' && (
            <>
              {fits.every((f) => !f.count) && <Note tone="error">{s.layout.noFit}</Note>}
              <div className="grid grid-cols-2 gap-2">
                {fits.map((f) => (
                  <button
                    type="button"
                    key={String(f.rotated)}
                    disabled={!f.count}
                    onClick={() => set((sh) => void (sh.rotateCells = f.rotated))}
                    className={cx(
                      'flex flex-col items-center rounded-xl p-3 transition-colors disabled:opacity-40',
                      sheet.rotateCells === f.rotated ? 'bg-accent-soft ring-2 ring-accent' : 'bg-panel hover:bg-panel-2',
                    )}
                  >
                    <GridThumb cols={f.cols} rows={f.rows} cellW={footprint(unit, f.rotated).w} cellH={footprint(unit, f.rotated).h} on={sheet.rotateCells === f.rotated} />
                    <span className={cx('mt-2 text-[15px] font-bold', sheet.rotateCells === f.rotated && 'text-accent')}>{s.layout.optionCount(f.count)}</span>
                    <span className="text-[12px] text-sub">
                      {s.layout.optionGrid(f.cols, f.rows)} · {f.rotated ? s.layout.rotated : s.layout.notRotated}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {sheet.mode === 'count' && <CountMode />}

          {sheet.mode === 'manual' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  onClick={() => set((sh) => void (sh.cells = gridCells(effectiveSheet(spec, { ...sh, mode: 'size' }), unit).map((c) => ({ x: round(c.x), y: round(c.y) }))))}
                >
                  <LayoutGrid size={15} /> {s.layout.manualFromGrid}
                </Button>
                <Button size="sm" onClick={() => set((sh) => void sh.cells.push({ x: sh.margin.left, y: sh.margin.top }))}>
                  <Plus size={15} /> {s.layout.manualAdd}
                </Button>
              </div>
            </>
          )}
        </Section>

        <Section title={s.layout.marks} className="border-t border-line">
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
            <Switch checked={sheet.foldMarks} onChange={(v) => set((sh) => void (sh.foldMarks = v))} label={s.layout.foldMarks} />
          )}
        </Section>

        <Group title={s.layout.advanced}>
          <Field label={s.layout.offset} info={s.layout.offsetHint}>
            <div className="grid grid-cols-2 gap-2">
              <NumInput prefix="↔" value={sheet.offsetX} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.offsetX = v), 'ox')} />
              <NumInput prefix="↕" value={sheet.offsetY} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.offsetY = v), 'oy')} />
            </div>
          </Field>
          {plan.back && (
            <Field label={s.layout.backOffset} info={s.layout.backOffsetHint}>
              <div className="grid grid-cols-2 gap-2">
                <NumInput prefix="↔" value={sheet.backOffsetX} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.backOffsetX = v), 'bx')} />
                <NumInput prefix="↕" value={sheet.backOffsetY} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.backOffsetY = v), 'by')} />
              </div>
            </Field>
          )}
          <Field label={s.layout.dpi} info={s.layout.dpiHint}>
            <Select value={sheet.dpi} onChange={(v) => set((sh) => void (sh.dpi = v))} options={[150, 200, 300, 400, 600].map((d) => ({ value: d, label: `${d} dpi` }))} />
          </Field>
        </Group>

        <Presets />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-panel max-md:sticky max-md:top-0 max-md:z-10 max-md:h-[50vh] max-md:flex-none max-md:border-b max-md:border-line">
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-5 max-md:h-11 max-md:px-4">
          <span className="text-[16px] font-bold whitespace-nowrap max-md:text-[15px]">{s.layout.perPage(perPage)}</span>
          {rows.length > 0 && <span className="min-w-0 truncate text-[14px] text-sub max-md:text-[13px]">{s.layout.summary(rows.length, sheets, !!plan.back)}</span>}
        </div>
        <SheetCanvas rows={rows} plan={plan} />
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
      <div className="mb-1.5 flex items-center justify-between">
        <span className="flex items-center gap-1 text-[12px] font-medium text-sub">
          {s.layout.margin} <InfoTip text={s.layout.marginHint} />
        </span>
        <button type="button" className="text-[12px] font-medium text-accent" onClick={() => setSplit(!split)}>
          {split ? s.layout.marginAll : s.layout.marginEach}
        </button>
      </div>
      {split ? (
        <div className="grid grid-cols-4 gap-1.5">
          {(['top', 'right', 'bottom', 'left'] as const).map((k) => (
            <Tip key={k} label={s.layout[k]}>
              <NumInput prefix={s.layout[(k + 'Short') as 'topShort']} value={m[k]} min={0} max={100} step={0.5} onChange={(v) => set((sh) => void (sh.margin[k] = v), 'm' + k)} />
            </Tip>
          ))}
        </div>
      ) : (
        <NumInput value={m.top} min={0} max={100} step={0.5} unit="mm" onChange={(v) => set((sh) => void (sh.margin = { top: v, right: v, bottom: v, left: v }), 'margin')} />
      )}
    </div>
  )
}

function GridThumb({ cols, rows, cellW, cellH, on }: { cols: number; rows: number; cellW: number; cellH: number; on?: boolean }) {
  if (!cols || !rows) return <div className="h-14" />
  const k = Math.min(72 / (cols * cellW), 56 / (rows * cellH))
  return (
    <svg width={cols * cellW * k + 2} height={rows * cellH * k + 2}>
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={1 + c * cellW * k}
            y={1 + r * cellH * k}
            width={cellW * k - 1.5}
            height={cellH * k - 1.5}
            rx={1}
            fill="#fff"
            style={{ stroke: on ? 'var(--color-accent)' : 'var(--color-muted)' }}
            strokeWidth={0.9}
          />
        )),
      )}
    </svg>
  )
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.05

function CountMode() {
  const project = useStore((st) => st.project)
  const { sheet, spec } = project
  const mutate = useStore((st) => st.mutate)
  const [n, setN] = useState(() => Math.max(1, sheet.cols * sheet.rows))
  const opts = countOptions(sheet, spec, n)
  return (
    <>
      <Field label={s.layout.countLabel}>
        <NumInput value={n} min={1} max={60} precision={0} unit={s.layout.countUnit} onChange={setN} />
      </Field>
      <div className="space-y-2">
        {opts.map((o) => {
          const current = sheet.cols === o.cols && sheet.rows === o.rows && sheet.rotateCells === o.rotated && Math.abs(spec.width - o.tagW) < 0.05
          return (
            <button
              type="button"
              key={`${o.cols}-${o.rows}-${o.rotated}`}
              aria-pressed={current}
              onClick={() => {
                if (current) return
                const resized = Math.abs(spec.width - o.tagW) >= 0.05 || Math.abs(spec.height - o.tagH) >= 0.05
                mutate((p) => {
                  if (resized) {
                    // remember the tag's own size once, so automatic can put it back
                    const prev = p.sheet.countResize
                    const keep = prev && near(p.spec.width, prev.toW) && near(p.spec.height, prev.toH)
                    p.sheet.countResize = { fromW: keep ? prev.fromW : p.spec.width, fromH: keep ? prev.fromH : p.spec.height, toW: o.tagW, toH: o.tagH }
                  }
                  resizeTag(p, o.tagW, o.tagH, true)
                  p.sheet.cols = o.cols
                  p.sheet.rows = o.rows
                  p.sheet.rotateCells = o.rotated
                  p.sheet.mode = 'count'
                })
                // the tag size changed too, so say so once (Ctrl+Z puts it back)
                if (resized) useStore.getState().setUI({ notice: s.layout.countApplied(o.tagW, o.tagH) })
              }}
              className={cx(
                'flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors',
                current ? 'bg-accent-soft ring-2 ring-accent' : 'bg-panel hover:bg-panel-2',
              )}
            >
              <GridThumb cols={o.cols} rows={o.rows} cellW={o.rotated ? o.tagH : o.tagW} cellH={o.rotated ? o.tagW : o.tagH} on={current} />
              <span className="min-w-0 flex-1 text-[13px]">
                <span className="block font-semibold">{s.layout.countOption(o.tagW, o.tagH)}</span>
                <span className="block text-[12px] text-sub">
                  {s.layout.optionGrid(o.cols, o.rows)}
                  {o.rotated && ` · ${s.layout.rotated}`}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumInput prefix={s.layout.colsShort} value={sheet.cols} min={1} max={20} precision={0} onChange={(v) => mutate((p) => void (p.sheet.cols = v))} />
        <NumInput prefix={s.layout.rowsShort} value={sheet.rows} min={1} max={30} precision={0} onChange={(v) => mutate((p) => void (p.sheet.rows = v))} />
      </div>
      <Switch checked={sheet.rotateCells} onChange={(v) => mutate((p) => void (p.sheet.rotateCells = v))} label={s.layout.rotate} />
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
    <Group title={s.layout.presets} info={s.layout.presetsHint} open={list.length > 0}>
      {list.map((p) => (
        <div key={p.id} className="group flex items-center gap-1">
          <button
            type="button"
            className="h-10 min-w-0 flex-1 truncate rounded-[10px] bg-panel px-3 text-left text-[13px] hover:bg-panel-2"
            onClick={() =>
              mutate((pr) => {
                pr.sheet = structuredClone(p.sheet)
                delete pr.sheet.countResize // belongs to the project it was saved from
                if (pr.spec.width !== p.tagW || pr.spec.height !== p.tagH) resizeTag(pr, p.tagW, p.tagH, true)
              })
            }
          >
            <span className="font-medium">{p.name}</span> <span className="text-[12px] text-muted">{p.tagW}×{p.tagH}</span>
          </button>
          <IconButton label={s.common.delete} tone="danger" onClick={() => save(list.filter((x) => x.id !== p.id))}>
            <X size={15} />
          </IconButton>
        </div>
      ))}
      {name === null ? (
        <Button size="sm" variant="ghost" onClick={() => setName('')}>
          <Plus size={15} /> {s.layout.savePreset}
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
            {s.common.save}
          </Button>
        </div>
      )}
    </Group>
  )
}

/** edges the dragged cell can stick to, with the guide line to draw */
function snapCell(i: number, x: number, y: number, w: number, h: number, plan: Plan, sheet: SheetSpec, page: { w: number; h: number }, tol: number) {
  const xs: [number, number][] = [] // [target for left edge, guide x]
  const ys: [number, number][] = []
  const addX = (left: number, guide: number) => xs.push([left, guide])
  const addY = (top: number, guide: number) => ys.push([top, guide])
  const m = sheet.margin
  addX(m.left, m.left)
  addX(page.w - m.right - w, page.w - m.right)
  addX((page.w - w) / 2, page.w / 2)
  addY(m.top, m.top)
  addY(page.h - m.bottom - h, page.h - m.bottom)
  addY((page.h - h) / 2, page.h / 2)
  plan.front.forEach((sl, j) => {
    if (j === i) return
    const r = sl.rect
    // side by side (with the chosen gap), and lined up
    addX(r.x + r.w + sheet.gapX, r.x + r.w + sheet.gapX / 2)
    addX(r.x - w - sheet.gapX, r.x - sheet.gapX / 2)
    addX(r.x, r.x)
    addX(r.x + r.w - w, r.x + r.w)
    addY(r.y + r.h + sheet.gapY, r.y + r.h + sheet.gapY / 2)
    addY(r.y - h - sheet.gapY, r.y - sheet.gapY / 2)
    addY(r.y, r.y)
    addY(r.y + r.h - h, r.y + r.h)
  })
  const best = (v: number, list: [number, number][]) => {
    let pick: [number, number] | null = null
    for (const c of list) if (Math.abs(c[0] - v) <= tol && (!pick || Math.abs(c[0] - v) < Math.abs(pick[0] - v))) pick = c
    return pick
  }
  const bx = best(x, xs)
  const by = best(y, ys)
  return { x: bx ? bx[0] : Math.round(x * 2) / 2, y: by ? by[0] : Math.round(y * 2) / 2, gx: bx?.[1] ?? null, gy: by?.[1] ?? null }
}

function SheetCanvas({ rows, plan }: { rows: ReturnType<typeof rowsForOutput>; plan: Plan }) {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const wrap = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [sel, setSel] = useState<number | null>(null)
  const [guide, setGuide] = useState<{ x: number | null; y: number | null }>({ x: null, y: null })
  const sample = useMemo(() => plan.front.map((_, i) => rows[i] ?? ({} as Record<string, string>)), [plan, rows])
  usePreload(project, project.faces, sample)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const warn = layoutWarnings(plan)
  const two = !!plan.back
  const page = pageSize(project.sheet)
  // a phone gets thinner margins around the page(s)
  const tight = size.w < 500
  const avail = tight ? (two ? (size.w - 56) / 2 : size.w - 40) : two ? (size.w - 112) / 2 : size.w - 80
  const width = Math.max(tight ? 100 : 200, Math.min(avail, ((size.h - (tight ? 72 : 96)) * page.w) / page.h))
  const scale = width / page.w
  const manual = project.sheet.mode === 'manual'
  const drag = useRef<{ i: number; sx: number; sy: number; ox: number; oy: number; dx: number; dy: number; moved: boolean } | null>(null)
  const empty = useMemo(() => project.faces.map((f) => f.name), [project.faces])

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={wrap} className="absolute inset-0 overflow-auto" onPointerDown={(e) => e.target === e.currentTarget && setSel(null)}>
        <div className={cx('flex min-h-full items-start justify-center', tight ? 'gap-4 p-4 pb-14' : 'gap-8 p-8 pb-24')} onPointerDown={(e) => e.target === e.currentTarget && setSel(null)}>
          <figure>
            {two && <figcaption className="mb-2 text-[13px] font-medium text-sub">{s.layout.frontPage}</figcaption>}
            <PagePreview project={project} plan={plan} side="front" rows={sample} width={width} showMargins emptyLabels={empty}>
              {manual &&
                plan.front.map((slot, i) => (
                  <div
                    key={i}
                    className={cx('absolute cursor-move touch-none rounded-[2px] outline', sel === i ? 'outline-2 outline-accent' : 'outline-1 outline-transparent hover:outline-accent/60')}
                    style={{ left: slot.rect.x * scale, top: slot.rect.y * scale, width: slot.rect.w * scale, height: slot.rect.h * scale }}
                    onPointerDown={(e) => {
                      setSel(i)
                      const c = project.sheet.cells[i]
                      // cell position vs drawn rect (offsets, rotation footprint)
                      drag.current = { i, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, dx: slot.rect.x - c.x, dy: slot.rect.y - c.y, moved: false }
                      ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current
                      if (!d) return
                      if (!d.moved) {
                        d.moved = true
                        useStore.getState().checkpoint()
                      }
                      const rx = d.ox + d.dx + (e.clientX - d.sx) / scale
                      const ry = d.oy + d.dy + (e.clientY - d.sy) / scale
                      const sn = e.altKey
                        ? { x: rx, y: ry, gx: null, gy: null }
                        : snapCell(d.i, rx, ry, slot.rect.w, slot.rect.h, plan, project.sheet, page, 8 / scale)
                      setGuide({ x: sn.gx, y: sn.gy })
                      mutate((p) => void (p.sheet.cells[d.i] = { x: round(sn.x - d.dx), y: round(sn.y - d.dy) }), { history: false })
                    }}
                    onPointerUp={() => {
                      drag.current = null
                      setGuide({ x: null, y: null })
                    }}
                  >
                    <span className="absolute top-1 left-1 rounded bg-surface/90 px-1 text-[10px] font-semibold text-sub tabular-nums">{i + 1}</span>
                  </div>
                ))}
              {guide.x !== null && <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#f04452]" style={{ left: guide.x * scale }} />}
              {guide.y !== null && <div className="pointer-events-none absolute right-0 left-0 h-px bg-[#f04452]" style={{ top: guide.y * scale }} />}
            </PagePreview>
          </figure>
          {two && (
            <figure>
              <figcaption className="mb-2 text-[13px] font-medium text-sub">{s.layout.backPage}</figcaption>
              <PagePreview project={project} plan={plan} side="back" rows={sample} width={width} emptyLabels={empty} />
            </figure>
          )}
        </div>
      </div>
      {/* floating so the page never jumps when a warning comes or goes */}
      <div className="pointer-events-none absolute bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {warn.offPage && <Toast tone="error" text={s.layout.warnOff} />}
        {warn.overlap && <Toast tone="error" text={s.layout.warnOverlap} />}
        {!warn.offPage && warn.tight && <Toast tone="warn" text={s.layout.warnTight} />}
        {manual && sel !== null && sel < project.sheet.cells.length && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-surface p-2 shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
            <span className="px-1 text-[13px] font-semibold text-sub">#{sel + 1}</span>
            <NumInput className="w-28" prefix="X" value={project.sheet.cells[sel].x} unit="mm" step={0.5} onChange={(v) => mutate((p) => void (p.sheet.cells[sel].x = v))} />
            <NumInput className="w-28" prefix="Y" value={project.sheet.cells[sel].y} unit="mm" step={0.5} onChange={(v) => mutate((p) => void (p.sheet.cells[sel].y = v))} />
            <IconButton
              label={s.layout.manualRemove}
              tone="danger"
              onClick={() => {
                mutate((p) => void p.sheet.cells.splice(sel, 1))
                setSel(null)
              }}
            >
              <Trash2 size={16} />
            </IconButton>
          </div>
        )}
      </div>
    </div>
  )
}

function Toast({ tone, text }: { tone: 'error' | 'warn'; text: string }) {
  return (
    <div
      className={cx(
        'flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.12)]',
        tone === 'error' ? 'bg-danger text-white' : 'bg-surface text-warn',
      )}
    >
      {tone === 'error' ? <CircleAlert size={16} /> : <TriangleAlert size={16} />}
      {text}
    </div>
  )
}
