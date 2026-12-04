import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ArrowRightLeft, Plus, Repeat, X } from 'lucide-react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, Field, Group, IconButton, NumInput, Section, Segmented, Switch, TextInput, cx } from '../components/ui'
import { FaceCanvas } from '../components/FaceCanvas'
import { TAG_PRESETS, type TagPreset } from '../model/presets'
import { newFace, uid } from '../model/defaults'
import type { Connection, Project, TagSpec } from '../model/types'
import { buildPlan, buildUnit, faceCount, isDuplex, isFold } from '../lib/imposition'
import { mul, translate, type Mat } from '../lib/geom'
import { drawFace } from '../lib/render'
import { useLoadTick, usePreload } from '../lib/hooks'

const MY_PRESETS = 'nametag-tag-presets'
const loadMine = (): TagPreset[] => {
  try {
    return JSON.parse(localStorage.getItem(MY_PRESETS) ?? '[]')
  } catch {
    return []
  }
}

/** change the tag size, optionally scaling the design to match */
export function resizeTag(p: Project, w: number, h: number, scaleDesign: boolean) {
  const fx = w / p.spec.width
  const fy = h / p.spec.height
  if (scaleDesign && (fx !== 1 || fy !== 1)) {
    const f = Math.min(fx, fy)
    for (const face of p.faces)
      for (const el of face.elements) {
        el.x *= fx
        el.w *= fx
        el.y *= fy
        el.h *= fy
        if (el.type === 'text') {
          el.fontSize = Math.round(el.fontSize * f * 4) / 4
          el.minFontSize = Math.max(4, Math.round(el.minFontSize * f * 4) / 4)
        }
        if (el.type === 'shape') {
          el.radius *= f
          el.strokeWidth *= f
        }
        if (el.type === 'image') {
          el.radius *= f
          el.offsetX *= fx
          el.offsetY *= fy
        }
        if (el.type === 'photo') el.radius *= f
      }
  }
  p.spec.width = w
  p.spec.height = h
  p.sheet.cells = []
}

const CONNECTIONS: Connection[] = ['single', 'fold-long', 'fold-short', 'duplex-long', 'duplex-short']

export function SpecStep() {
  const project = useStore((st) => st.project)
  const spec = project.spec
  const mutate = useStore((st) => st.mutate)
  const [scaleDesign, setScaleDesign] = useState(true)
  const [mine, setMine] = useState<TagPreset[]>(loadMine)
  const [naming, setNaming] = useState<string | null>(null)

  const setSize = (w: number, h: number) => mutate((p) => resizeTag(p, w, h, scaleDesign))
  const setConn = (c: Connection) =>
    mutate((p) => {
      p.spec.connection = c
      if (c !== 'single' && p.faces.length < 2) p.faces.push(newFace(s.spec.back))
      p.sheet.cells = []
    })
  const two = faceCount(spec) === 2
  const saveMine = (next: TagPreset[]) => {
    setMine(next)
    localStorage.setItem(MY_PRESETS, JSON.stringify(next))
  }

  return (
    <div className="flex h-full max-md:flex-col max-md:overflow-y-auto">
      <aside className="scroll-thin w-[400px] shrink-0 overflow-auto border-r border-line bg-surface max-md:order-2 max-md:w-full max-md:overflow-visible max-md:border-r-0">
        <Section title={s.spec.size} info={s.spec.sizeHint}>
          <div className="grid grid-cols-3 gap-2">
            {[...TAG_PRESETS, ...mine].map((pr) => {
              const on = pr.width === spec.width && pr.height === spec.height
              const k = 30 / Math.max(pr.width, pr.height)
              return (
                <div key={pr.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => setSize(pr.width, pr.height)}
                    className={cx(
                      'flex h-[88px] w-full flex-col items-center justify-center gap-1.5 rounded-xl px-1 transition-colors',
                      on ? 'bg-accent-soft text-accent ring-2 ring-accent' : 'bg-panel text-ink hover:bg-panel-2',
                    )}
                  >
                    <span className="flex h-8 items-center">
                      <span className={cx('block rounded-[3px] border-[1.5px]', on ? 'border-accent bg-surface' : 'border-muted bg-surface')} style={{ width: pr.width * k, height: pr.height * k }} />
                    </span>
                    <span className="text-[13px] font-semibold tabular-nums">
                      {pr.width}×{pr.height}
                    </span>
                    <span className={cx('w-full truncate px-1 text-center text-[11px]', on ? 'text-accent' : 'text-muted')}>{pr.label}</span>
                  </button>
                  {mine.includes(pr) && (
                    <span className="absolute -top-1.5 -right-1.5 hidden group-hover:block">
                      <IconButton size={22} label={s.common.delete} className="bg-ink text-surface hover:bg-ink hover:text-surface" onClick={() => saveMine(mine.filter((m) => m.id !== pr.id))}>
                        <X size={12} />
                      </IconButton>
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex items-end gap-2">
            <Field label={s.spec.width} className="flex-1">
              <NumInput value={spec.width} min={10} max={400} step={1} unit="mm" onChange={(v) => setSize(v, spec.height)} />
            </Field>
            <IconButton label={s.spec.swap} size={36} onClick={() => setSize(spec.height, spec.width)} className="bg-panel">
              <ArrowRightLeft size={16} />
            </IconButton>
            <Field label={s.spec.height} className="flex-1">
              <NumInput value={spec.height} min={10} max={400} step={1} unit="mm" onChange={(v) => setSize(spec.width, v)} />
            </Field>
          </div>
          <Switch checked={scaleDesign} onChange={setScaleDesign} label={s.spec.scaleDesign} info={s.spec.scaleDesignHint} />
          {naming === null ? (
            <Button size="sm" variant="ghost" onClick={() => setNaming('')}>
              <Plus size={15} /> {s.spec.savePreset}
            </Button>
          ) : (
            <div className="flex gap-2">
              <TextInput autoFocus placeholder={s.spec.presetName} value={naming} onChange={(e) => setNaming(e.target.value)} />
              <Button
                variant="primary"
                onClick={() => {
                  saveMine([...mine, { id: uid(), label: naming.trim() || s.spec.myPresets, width: spec.width, height: spec.height }])
                  setNaming(null)
                }}
              >
                {s.common.save}
              </Button>
            </div>
          )}
        </Section>

        <Section title={s.spec.faces} className="border-t border-line">
          <div className="space-y-2">
            {CONNECTIONS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setConn(c)}
                title={s.spec.connHint[c]}
                className={cx(
                  'flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors',
                  spec.connection === c ? 'bg-accent-soft ring-2 ring-accent' : 'bg-panel hover:bg-panel-2',
                )}
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface">
                  <ConnDiagram spec={{ ...spec, connection: c }} />
                </span>
                <span className="min-w-0">
                  <span className={cx('block text-[14px] font-semibold', spec.connection === c && 'text-accent')}>{s.spec.conn[c]}</span>
                  <span className="block text-[12px] leading-snug text-sub max-md:hidden">{s.spec.connHint[c]}</span>
                </span>
              </button>
            ))}
          </div>
        </Section>

        {two && (
          <Section title={s.spec.flip} info={s.spec.flipHint} className="border-t border-line">
            <Segmented
              className="w-full"
              value={spec.flipStyle}
              onChange={(v) => mutate((p) => void (p.spec.flipStyle = v))}
              options={[
                { value: 'side', label: s.spec.flipSide },
                { value: 'up', label: s.spec.flipUp },
              ]}
            />
          </Section>
        )}

        <Group title={s.spec.more}>
          <Field label={s.spec.bleed} info={s.spec.bleedHint}>
            <NumInput value={spec.bleed} min={0} max={5} step={0.5} unit="mm" onChange={(v) => mutate((p) => void (p.spec.bleed = v))} />
          </Field>
          {two && <Switch checked={spec.backFlip} onChange={(v) => mutate((p) => void (p.spec.backFlip = v))} label={s.spec.backFlip} info={s.spec.backFlipHint} />}
        </Group>
      </aside>

      <div className="min-w-0 flex-1 overflow-auto bg-work max-md:sticky max-md:top-0 max-md:z-10 max-md:h-[40vh] max-md:flex-none max-md:border-b max-md:border-line">
        <SpecPreview />
      </div>
    </div>
  )
}

/** tiny schematic of how front and back sit on the paper */
function ConnDiagram({ spec }: { spec: TagSpec }) {
  const unit = buildUnit(spec, 0)
  const size = 40
  const k = size / Math.max(unit.w, unit.h, isDuplex(spec.connection) ? spec.width * 1.25 : 0)
  const label = (m: Mat, text: string, key: number) => {
    const [a, b, , , e, f] = m
    const cx = a * (spec.width / 2) + m[2] * (spec.height / 2) + e
    const cy = b * (spec.width / 2) + m[3] * (spec.height / 2) + f
    const rot = (Math.atan2(b, a) * 180) / Math.PI
    return (
      <text key={key} x={cx * k} y={cy * k} fontSize={9} fontWeight={600} textAnchor="middle" dominantBaseline="central" transform={`rotate(${rot} ${cx * k} ${cy * k})`} fill="#4e5968">
        {text}
      </text>
    )
  }
  return (
    <svg width={size + 4} height={size + 4} viewBox={`-2 -2 ${size + 4} ${size + 4}`} className="shrink-0">
      {isDuplex(spec.connection) && (
        <rect x={spec.width * k * 0.25} y={spec.height * k * 0.25} width={spec.width * k} height={spec.height * k} rx={1.5} fill="#e5e8eb" stroke="#b0b8c1" strokeWidth={0.8} strokeDasharray="2 1.5" />
      )}
      {unit.faces.map((f, i) => (
        <rect key={i} x={f.box.x * k} y={f.box.y * k} width={f.box.w * k} height={f.box.h * k} rx={1.5} fill="#fff" stroke="#4e5968" strokeWidth={1} />
      ))}
      {unit.fold && <line x1={unit.fold[0] * k} y1={unit.fold[1] * k} x2={unit.fold[2] * k} y2={unit.fold[3] * k} stroke="#3182f6" strokeWidth={1.2} strokeDasharray="2 1.5" />}
      {unit.faces.map((f, i) => label(f.m, f.face === 0 ? s.spec.frontShort : s.spec.backShort, i))}
    </svg>
  )
}

/** printed sheet → finished tag, drawn at one shared scale so the two can be compared */
function SpecPreview() {
  const project = useStore((st) => st.project)
  const row = project.data.rows[0] ?? null
  usePreload(project, project.faces, [row])
  const { spec } = project
  const two = faceCount(spec) === 2
  const [turned, setTurned] = useState(false)
  useEffect(() => setTurned(false), [spec.connection, spec.flipStyle])
  const { width: W, height: H } = spec
  const unit = useMemo(() => buildUnit(spec, 0), [spec])
  const duplex = isDuplex(spec.connection)
  const fold = isFold(spec.connection)
  const GAP = 10 // mm between the two printed sides in duplex mode
  const printedW = duplex ? W * 2 + GAP : unit.w
  const printedH = duplex ? H : unit.h
  // the drawings fill the space they have; px per mm is shared by both pictures
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ w: 900, h: 700 })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // room left for the drawings after margins, captions, arrow and buttons
  const k = Math.max(
    1,
    Math.min(
      8,
      two ? (room.w - 32 - (room.w < 500 ? 84 : 168)) / (printedW + W) : (room.w - 32) / W,
      two ? (room.h - 24 - 120) / Math.max(printedH, H) : (room.h - 24 - 48) / H,
    ),
  )
  const flipAxis = spec.flipStyle === 'side' ? 'rotateY' : 'rotateX'
  const empty = (i: number) => project.faces[i]?.name ?? ''

  return (
    <div ref={box} className="flex h-full min-h-0 flex-col items-center justify-center p-6 max-md:p-3">
      {/* drawings sit straight on the gray workspace like paper on a desk, no card around them */}
      <div>
        {two ? (
          <div className="flex items-center gap-8 max-md:gap-2">
            <figure className="flex flex-col items-center">
              <StepCaption n={1} text={s.spec.printed} />
              <PrintedUnit k={k} gap={GAP} />
              <div className="mt-3 flex w-full justify-center gap-6 text-[12px] whitespace-nowrap text-sub max-md:mt-2 max-md:text-[11px]">
                {fold && (
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-5 border-t-2 border-dashed border-accent" />
                    {s.spec.foldLine}
                  </span>
                )}
                {duplex && <span>{s.spec.duplexSides}</span>}
              </div>
            </figure>
            <div className="flex w-24 shrink-0 flex-col items-center gap-2 text-center max-md:w-16">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-accent shadow-sm">
                <ArrowRight size={20} />
              </span>
              <span className="text-[12px] leading-snug font-medium text-sub max-md:text-[11px]">{fold ? s.spec.actFold : s.spec.actDuplex}</span>
            </div>
            <figure className="flex flex-col items-center">
              <StepCaption n={2} text={s.spec.folded} />
              <div style={{ perspective: 900 }}>
                <div
                  className="relative transition-transform duration-700"
                  style={{ width: W * k, height: H * k, transformStyle: 'preserve-3d', transform: turned ? `${flipAxis}(180deg)` : 'none' }}
                >
                  <div className="absolute inset-0 shadow-[0_6px_20px_rgba(0,0,0,0.16)]" style={{ backfaceVisibility: 'hidden' }}>
                    <FaceCanvas face={project.faces[0]} project={project} row={row} width={W * k} emptyLabel={empty(0)} />
                  </div>
                  {project.faces[1] && (
                    <div className="absolute inset-0 shadow-[0_6px_20px_rgba(0,0,0,0.16)]" style={{ backfaceVisibility: 'hidden', transform: `${flipAxis}(180deg)` }}>
                      <FaceCanvas face={project.faces[1]} project={project} row={row} width={W * k} emptyLabel={empty(1)} />
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface px-3 text-[13px] font-medium whitespace-nowrap text-ink shadow-sm transition-colors hover:bg-panel max-md:mt-2.5 max-md:h-7 max-md:px-2 max-md:text-[12px]"
                onClick={() => setTurned(!turned)}
              >
                <Repeat size={15} /> {turned ? s.spec.seeFront : s.spec.seeBack}
              </button>
            </figure>
          </div>
        ) : (
          <figure className="flex flex-col items-center">
            <StepCaption text={s.spec.singleLook} />
            <div className="shadow-[0_6px_20px_rgba(0,0,0,0.16)]">
              <FaceCanvas face={project.faces[0]} project={project} row={row} width={W * k} emptyLabel={empty(0)} />
            </div>
          </figure>
        )}
      </div>
    </div>
  )
}

function StepCaption({ n, text }: { n?: number; text: string }) {
  return (
    <figcaption className="mb-4 flex items-center gap-2 text-[14px] font-semibold whitespace-nowrap max-md:mb-2 max-md:gap-1.5 max-md:text-[12px]">
      {n && <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[12px] text-surface">{n}</span>}
      {text}
    </figcaption>
  )
}

/** the faces as they come out of the printer, for one tag */
function PrintedUnit({ k, gap }: { k: number; gap: number }) {
  const project = useStore((st) => st.project)
  const ref = useRef<HTMLCanvasElement>(null)
  const tick = useLoadTick()
  const row = project.data.rows[0] ?? null
  const plan = useMemo(
    () =>
      buildPlan({ ...project.spec, bleed: 0 }, { ...project.sheet, mode: 'manual', cells: [{ x: 0, y: 0 }], rotateCells: false, offsetX: 0, offsetY: 0, backOffsetX: 0, backOffsetY: 0 }),
    [project.spec, project.sheet],
  )
  const slot = plan.front[0]
  const back = plan.back?.[0]
  const g = back ? gap : 0
  const totalW = slot.rect.w + (back ? slot.rect.w + g : 0)
  const pxW = totalW * k
  const pxH = slot.rect.h * k

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = pxW * dpr
    c.height = pxH * dpr
    const ctx = c.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    const base: Mat = [k * dpr, 0, 0, k * dpr, -slot.rect.x * k * dpr, -slot.rect.y * k * dpr]
    const drawOne = (m: Mat, faceIdx: number, box: { x: number; y: number; w: number; h: number }) => {
      const face = project.faces[faceIdx]
      if (!face) return
      ctx.save()
      ctx.setTransform(...base)
      // paper only where a side is printed, so the duplex gap shows the workspace
      ctx.fillStyle = '#fff'
      ctx.fillRect(box.x, box.y, box.w, box.h)
      ctx.beginPath()
      ctx.rect(box.x, box.y, box.w, box.h)
      ctx.clip()
      ctx.setTransform(...mul(base, m))
      drawFace(ctx, face, project.spec.width, project.spec.height, { project, row, quality: 'proxy', editor: false, emptyLabel: face.name })
      ctx.restore()
      ctx.save()
      ctx.setTransform(...base)
      ctx.strokeStyle = '#b0b8c1'
      ctx.lineWidth = 1 / k
      ctx.strokeRect(box.x, box.y, box.w, box.h)
      ctx.restore()
    }
    for (const pl of slot.placements) drawOne(pl.m, pl.face, pl.box)
    if (back) {
      const dx = slot.rect.x + slot.rect.w + g - back.rect.x
      const dy = slot.rect.y - back.rect.y
      const pl = back.placements[0]
      const b = pl.box
      drawOne(mul(translate(dx, dy), pl.m), 1, { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h })
    }
    if (slot.fold) {
      ctx.setTransform(...base)
      ctx.strokeStyle = '#3182f6'
      ctx.lineWidth = 2 / k
      ctx.setLineDash([5 / k, 4 / k])
      ctx.beginPath()
      ctx.moveTo(slot.fold[0], slot.fold[1])
      ctx.lineTo(slot.fold[2], slot.fold[3])
      ctx.stroke()
    }
  }, [project, row, plan, slot, back, k, pxW, pxH, g, tick])

  return (
    <div className="relative" style={{ width: pxW }}>
      <canvas ref={ref} style={{ width: pxW, height: pxH }} className="block drop-shadow-[0_4px_10px_rgba(0,0,0,0.12)]" />
      {back && (
        <div className="mt-2 flex text-[12px] text-muted">
          <span style={{ width: slot.rect.w * k }} className="text-center">
            {s.spec.sheetFront}
          </span>
          <span style={{ width: g * k }} />
          <span style={{ width: slot.rect.w * k }} className="text-center">
            {s.spec.sheetBack}
          </span>
        </div>
      )}
    </div>
  )
}
