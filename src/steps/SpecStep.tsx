import { useEffect, useMemo, useRef, useState } from 'react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, Check, Field, NumInput, Note, Section, TextInput, cx } from '../components/ui'
import { FaceCanvas } from '../components/FaceCanvas'
import { TAG_PRESETS, type TagPreset } from '../model/presets'
import { newFace, uid } from '../model/defaults'
import type { Connection, Project, TagSpec } from '../model/types'
import { buildPlan, buildUnit, faceCount, isDuplex } from '../lib/imposition'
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

  return (
    <div className="flex h-full">
      <aside className="w-96 shrink-0 overflow-auto border-r border-line">
        <Section title={s.spec.size}>
          <p className="text-[11px] leading-snug text-muted">{s.spec.sizeHint}</p>
          <div className="flex items-end gap-2">
            <Field label={s.spec.width} className="flex-1">
              <NumInput value={spec.width} min={10} max={400} step={1} unit="mm" onChange={(v) => setSize(v, spec.height)} />
            </Field>
            <Button title={s.spec.swap} onClick={() => setSize(spec.height, spec.width)} aria-label={s.spec.swap}>
              ⇄
            </Button>
            <Field label={s.spec.height} className="flex-1">
              <NumInput value={spec.height} min={10} max={400} step={1} unit="mm" onChange={(v) => setSize(spec.width, v)} />
            </Field>
          </div>
          <Check checked={scaleDesign} onChange={setScaleDesign} label={s.spec.scaleDesign} />
          <div>
            <span className="mb-1 block text-xs text-muted">{s.spec.presets}</span>
            <div className="flex flex-wrap gap-1">
              {[...TAG_PRESETS, ...mine].map((pr) => (
                <span key={pr.id} className="group relative">
                  <Button size="sm" active={pr.width === spec.width && pr.height === spec.height} onClick={() => setSize(pr.width, pr.height)}>
                    {pr.label}
                  </Button>
                  {mine.includes(pr) && (
                    <button
                      type="button"
                      className="absolute -top-1.5 -right-1.5 hidden h-4 w-4 rounded-full bg-ink text-[9px] text-white group-hover:block"
                      aria-label={s.common.delete}
                      onClick={() => {
                        const next = mine.filter((m) => m.id !== pr.id)
                        setMine(next)
                        localStorage.setItem(MY_PRESETS, JSON.stringify(next))
                      }}
                    >
                      ✕
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
          {naming === null ? (
            <Button size="sm" variant="ghost" onClick={() => setNaming('')}>
              + {s.spec.savePreset}
            </Button>
          ) : (
            <div className="flex gap-2">
              <TextInput autoFocus placeholder={s.spec.presetName} value={naming} onChange={(e) => setNaming(e.target.value)} />
              <Button
                size="md"
                variant="primary"
                onClick={() => {
                  const label = `${naming.trim() || s.spec.myPresets} ${spec.width}×${spec.height}`
                  const next = [...mine, { id: uid(), label, width: spec.width, height: spec.height }]
                  setMine(next)
                  localStorage.setItem(MY_PRESETS, JSON.stringify(next))
                  setNaming(null)
                }}
              >
                {s.common.apply}
              </Button>
            </div>
          )}
        </Section>

        <Section title={s.spec.faces}>
          <div className="grid grid-cols-1 gap-1.5">
            {(
              [
                ['single', s.spec.single, s.spec.singleHint],
                ['fold-long', s.spec.foldLong, s.spec.foldLongHint],
                ['fold-short', s.spec.foldShort, s.spec.foldShortHint],
                ['duplex-long', s.spec.duplexLong, s.spec.duplexLongHint],
                ['duplex-short', s.spec.duplexShort, s.spec.duplexShortHint],
              ] as [Connection, string, string][]
            ).map(([c, label, hint]) => (
              <button
                type="button"
                key={c}
                onClick={() => setConn(c)}
                className={cx(
                  'flex items-center gap-3 rounded border px-2.5 py-2 text-left',
                  spec.connection === c ? 'border-accent bg-accent-soft' : 'border-line hover:border-[#c5c9ce]',
                )}
              >
                <ConnDiagram spec={{ ...spec, connection: c }} />
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="block text-[11px] leading-snug text-muted">{hint}</span>
                </span>
              </button>
            ))}
          </div>
          {two && <Note>{s.spec.foldTip}</Note>}
        </Section>

        {two && (
          <Section title={s.spec.flip}>
            {(
              [
                ['side', s.spec.flipSide, s.spec.flipSideHint],
                ['up', s.spec.flipUp, s.spec.flipUpHint],
              ] as const
            ).map(([v, label, hint]) => (
              <label key={v} className="flex cursor-pointer items-start gap-2">
                <input
                  type="radio"
                  className="mt-0.5 accent-[#1f5fbf]"
                  checked={spec.flipStyle === v}
                  onChange={() => mutate((p) => void (p.spec.flipStyle = v))}
                />
                <span>
                  {label}
                  <span className="block text-[11px] text-muted">{hint}</span>
                </span>
              </label>
            ))}
            <Check checked={spec.backFlip} onChange={(v) => mutate((p) => void (p.spec.backFlip = v))} label={s.spec.backFlip} hint={s.spec.backFlipHint} />
          </Section>
        )}

        <Section title={s.spec.bleed}>
          <NumInput value={spec.bleed} min={0} max={5} step={0.5} unit="mm" onChange={(v) => mutate((p) => void (p.spec.bleed = v))} />
          <p className="text-[11px] leading-snug text-muted">{s.spec.bleedHint}</p>
        </Section>
      </aside>

      <div className="min-w-0 flex-1 overflow-auto bg-panel p-8">
        <SpecPreview />
      </div>
    </div>
  )
}

/** tiny schematic of how front and back sit on the paper */
function ConnDiagram({ spec }: { spec: TagSpec }) {
  const unit = buildUnit(spec, 0)
  const size = 44
  const k = size / Math.max(unit.w, unit.h, isDuplex(spec.connection) ? spec.width * 1.25 : 0)
  const label = (m: Mat, text: string) => {
    const [a, b, , , e, f] = m
    const cx = a * (spec.width / 2) + m[2] * (spec.height / 2) + e
    const cy = b * (spec.width / 2) + m[3] * (spec.height / 2) + f
    const rot = (Math.atan2(b, a) * 180) / Math.PI
    return (
      <text key={text} x={cx * k} y={cy * k} fontSize={9} textAnchor="middle" dominantBaseline="central" transform={`rotate(${rot} ${cx * k} ${cy * k})`} fill="#1c1f23">
        {text}
      </text>
    )
  }
  return (
    <svg width={size + 4} height={size + 4} viewBox={`-2 -2 ${size + 4} ${size + 4}`} className="shrink-0">
      {isDuplex(spec.connection) && (
        <rect x={spec.width * k * 0.25} y={spec.height * k * 0.25} width={spec.width * k} height={spec.height * k} fill="#e2e4e7" stroke="#9aa0a6" strokeWidth={0.8} strokeDasharray="2 1.5" />
      )}
      {unit.faces.map((f) => (
        <rect key={f.face} x={f.box.x * k} y={f.box.y * k} width={f.box.w * k} height={f.box.h * k} fill="#fff" stroke="#1c1f23" strokeWidth={0.9} />
      ))}
      {unit.fold && (
        <line x1={unit.fold[0] * k} y1={unit.fold[1] * k} x2={unit.fold[2] * k} y2={unit.fold[3] * k} stroke="#1f5fbf" strokeWidth={1} strokeDasharray="2 1.5" />
      )}
      {unit.faces.map((f) => label(f.m, f.face === 0 ? s.spec.frontShort : s.spec.backShort))}
    </svg>
  )
}

function SpecPreview() {
  const project = useStore((st) => st.project)
  const row = project.data.rows[0] ?? null
  usePreload(project, project.faces, [row])
  const two = faceCount(project.spec) === 2
  const [turned, setTurned] = useState(false)
  useEffect(() => setTurned(false), [project.spec.connection, project.spec.flipStyle])
  const { width: W, height: H } = project.spec
  const cardW = Math.min(320, 320 * (W / Math.max(W, H)) * (W >= H ? 1 : 1.3))
  const flipAxis = project.spec.flipStyle === 'side' ? 'rotateY' : 'rotateX'

  return (
    <div className="mx-auto flex max-w-4xl flex-wrap items-start justify-center gap-12">
      <figure>
        <figcaption className="mb-3 text-xs font-semibold text-muted">{s.spec.printed}</figcaption>
        <PrintedUnit />
      </figure>
      <figure>
        <figcaption className="mb-3 text-xs font-semibold text-muted">{s.spec.folded}</figcaption>
        <div style={{ perspective: 900 }}>
          <div
            className="relative transition-transform duration-700"
            style={{ width: cardW, height: (cardW * H) / W, transformStyle: 'preserve-3d', transform: turned ? `${flipAxis}(180deg)` : 'none' }}
          >
            <div className="absolute inset-0 shadow-md" style={{ backfaceVisibility: 'hidden' }}>
              <FaceCanvas face={project.faces[0]} project={project} row={row} width={cardW} />
            </div>
            {two && project.faces[1] && (
              <div className="absolute inset-0 shadow-md" style={{ backfaceVisibility: 'hidden', transform: `${flipAxis}(180deg)` }}>
                <FaceCanvas face={project.faces[1]} project={project} row={row} width={cardW} />
              </div>
            )}
          </div>
        </div>
        {two && (
          <div className="mt-4 text-center">
            <Button onClick={() => setTurned(!turned)}>↻ {s.spec.turn}</Button>
            <div className="mt-1 text-xs text-muted">{turned ? s.spec.back : s.spec.front}</div>
          </div>
        )}
      </figure>
    </div>
  )
}

/** the faces as they come out of the printer, for one tag */
function PrintedUnit() {
  const project = useStore((st) => st.project)
  const ref = useRef<HTMLCanvasElement>(null)
  const tick = useLoadTick()
  const row = project.data.rows[0] ?? null
  const plan = useMemo(
    () =>
      buildPlan(project.spec, { ...project.sheet, mode: 'manual', cells: [{ x: 0, y: 0 }], rotateCells: false, offsetX: 0, offsetY: 0, backOffsetX: 0, backOffsetY: 0 }),
    [project.spec, project.sheet],
  )
  const slot = plan.front[0]
  const back = plan.back?.[0]
  const gap = back ? 14 : 0
  const totalW = slot.rect.w + (back ? slot.rect.w + gap : 0)
  const scale = Math.min(360 / totalW, 360 / slot.rect.h)
  const pxW = totalW * scale
  const pxH = slot.rect.h * scale

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = pxW * dpr
    c.height = pxH * dpr
    const ctx = c.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    const base: Mat = [scale * dpr, 0, 0, scale * dpr, 0, 0]
    const drawOne = (m: Mat, faceIdx: number, box: { x: number; y: number; w: number; h: number }) => {
      const face = project.faces[faceIdx]
      if (!face) return
      ctx.save()
      ctx.setTransform(...base)
      ctx.beginPath()
      ctx.rect(box.x, box.y, box.w, box.h)
      ctx.clip()
      ctx.setTransform(...mul(base, m))
      drawFace(ctx, face, project.spec.width, project.spec.height, { project, row, quality: 'proxy', editor: false })
      ctx.restore()
      ctx.save()
      ctx.setTransform(...base)
      ctx.strokeStyle = '#9aa0a6'
      ctx.lineWidth = 0.3
      ctx.strokeRect(box.x, box.y, box.w, box.h)
      ctx.restore()
    }
    for (const pl of slot.placements) drawOne(pl.m, pl.face, pl.box)
    if (back) {
      const shift = translate(slot.rect.w + gap - back.rect.x, -back.rect.y)
      const pl = back.placements[0]
      const b = pl.box
      drawOne(mul(shift, pl.m), 1, { x: b.x + slot.rect.w + gap - back.rect.x, y: b.y - back.rect.y, w: b.w, h: b.h })
    }
    if (slot.fold) {
      ctx.setTransform(...base)
      ctx.strokeStyle = '#1f5fbf'
      ctx.lineWidth = 0.4
      ctx.setLineDash([2, 1.5])
      ctx.beginPath()
      ctx.moveTo(slot.fold[0], slot.fold[1])
      ctx.lineTo(slot.fold[2], slot.fold[3])
      ctx.stroke()
    }
  }, [project, row, plan, slot, back, scale, pxW, pxH, gap, tick])

  return (
    <div>
      <canvas ref={ref} style={{ width: pxW, height: pxH }} className="bg-white shadow-sm" />
      <div className="mt-2 flex justify-between text-[11px] text-muted" style={{ width: pxW }}>
        {slot.fold ? <span className="text-accent">- - {s.spec.foldLine}</span> : <span />}
        {back && <span>{s.spec.printedOnBack} →</span>}
      </div>
    </div>
  )
}
