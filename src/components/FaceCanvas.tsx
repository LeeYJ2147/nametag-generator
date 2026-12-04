import { useEffect, useRef } from 'react'
import type { Face, Project, Row } from '../model/types'
import { drawFace } from '../lib/render'
import { useLoadTick } from '../lib/hooks'

/** a face drawn at a fixed on-screen width (thumbnails, previews) */
export function FaceCanvas({
  face,
  project,
  row,
  width,
  bleed = 0,
  className,
  style,
  emptyLabel,
}: {
  face: Face
  project: Project
  row: Row | null
  width: number
  bleed?: number
  className?: string
  style?: React.CSSProperties
  /** hatch + label when the face is still empty */
  emptyLabel?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const tick = useLoadTick()
  const { width: W, height: H } = project.spec
  const scale = width / (W + 2 * bleed)
  const height = (H + 2 * bleed) * scale
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(width * dpr)
    c.height = Math.round(height * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, bleed * scale * dpr, bleed * scale * dpr)
    drawFace(ctx, face, W, H, { project, row, quality: 'proxy', editor: false, emptyLabel })
  }, [face, project, row, width, height, scale, bleed, W, H, tick, emptyLabel])
  return <canvas ref={ref} className={className} style={{ width, height, ...style }} />
}
