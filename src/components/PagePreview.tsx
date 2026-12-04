import { useEffect, useRef } from 'react'
import type { Project, Row } from '../model/types'
import type { Plan, Slot } from '../lib/imposition'
import { mul, type Mat } from '../lib/geom'
import { drawFace } from '../lib/render'
import { useLoadTick } from '../lib/hooks'
import { pageMarks } from '../lib/marks'

/** one printed page drawn with real data, as it will come out of the printer */
export function PagePreview({
  project,
  plan,
  side,
  rows,
  width,
  showMargins,
  children,
  className,
  emptyLabels,
}: {
  project: Project
  plan: Plan
  side: 'front' | 'back'
  /** one per slot; undefined = empty slot (drawn as outline) */
  rows: (Row | undefined)[]
  width: number
  showMargins?: boolean
  children?: React.ReactNode
  className?: string
  /** per face: label shown on hatching while that face has no design */
  emptyLabels?: string[]
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const tick = useLoadTick()
  const scale = width / plan.pageW
  const height = plan.pageH * scale

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(width * dpr)
    c.height = Math.round(height * dpr)
    const slots: Slot[] = (side === 'front' ? plan.front : plan.back) ?? []
    const ctx = c.getContext('2d')!
    const k = scale * dpr
    const base: Mat = [k, 0, 0, k, 0, 0]
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.setTransform(...base)
    const thin = 1 / (scale)

    if (showMargins) {
      const m = project.sheet.margin
      ctx.strokeStyle = '#a9c8f5'
      ctx.lineWidth = thin
      ctx.setLineDash([3 * thin, 3 * thin])
      ctx.strokeRect(m.left, m.top, plan.pageW - m.left - m.right, plan.pageH - m.top - m.bottom)
      ctx.setLineDash([])
    }

    slots.forEach((slot, i) => {
      const row = rows[i]
      for (const pl of slot.placements) {
        const face = project.faces[pl.face]
        if (!face) continue
        if (row) {
          ctx.save()
          ctx.setTransform(...base)
          ctx.beginPath()
          ctx.rect(pl.clip.x, pl.clip.y, pl.clip.w, pl.clip.h)
          ctx.clip()
          ctx.setTransform(...mul(base, pl.m))
          drawFace(ctx, face, project.spec.width, project.spec.height, { project, row, quality: 'proxy', editor: false, emptyLabel: emptyLabels?.[pl.face] })
          ctx.restore()
        }
        if (!row) {
          // a slot nobody is printed in: only a dashed placeholder on screen
          ctx.setTransform(...base)
          ctx.strokeStyle = '#b8bec5'
          ctx.lineWidth = thin
          ctx.setLineDash([2 * thin, 2 * thin])
          ctx.strokeRect(pl.box.x, pl.box.y, pl.box.w, pl.box.h)
          ctx.setLineDash([])
        }
      }
    })

    // cut and fold marks exactly as the PDF prints them (front pages only, like the PDF);
    // drawn at least 1px wide so they stay visible at this small size
    if (side === 'front') {
      const used = slots.filter((_, i) => rows[i])
      const m = pageMarks(used, project.sheet, plan)
      ctx.setTransform(...base)
      ctx.lineWidth = thin
      ctx.strokeStyle = '#bfbfbf'
      for (const r of m.outlines) ctx.strokeRect(r.x, r.y, r.w, r.h)
      const seg = (s: number[]) => {
        ctx.beginPath()
        ctx.moveTo(s[0], s[1])
        ctx.lineTo(s[2], s[3])
        ctx.stroke()
      }
      ctx.strokeStyle = '#595959'
      m.cuts.forEach(seg)
      ctx.strokeStyle = '#999999'
      ctx.setLineDash([Math.max(1.5, 3 * thin), Math.max(1.5, 3 * thin)])
      m.folds.forEach(seg)
      ctx.setLineDash([])
    }
  }, [project, plan, side, rows, width, height, scale, showMargins, tick, emptyLabels])

  return (
    <div className={`relative shrink-0 shadow-[0_2px_10px_rgba(0,0,0,0.10)] ${className ?? ''}`} style={{ width, height }}>
      <canvas ref={ref} style={{ width, height }} className="block" />
      {children}
    </div>
  )
}
