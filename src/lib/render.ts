import { s } from '../i18n'
// Draws a face onto a canvas. Used by the editor, the previews and the PDF
// export (for everything except text, QR codes and photos, which the PDF draws
// itself so they stay sharp).
import type { El, Face, ImageEl, PhotoEl, Project, QrEl, Row, ShapeEl, TextEl } from '../model/types'
import { getImage } from './assets'
import { getFont, loadFont, type LoadedFont } from './fonts'
import { processed, type Quality } from './imageProcess'
import { qrMatrix, qrRuns } from './qr'
import { evalCondition, fillTemplate, normalizeFileKey } from './template'
import { layoutText, type TextLayout } from './textLayout'

export interface RenderOpts {
  project: Pick<Project, 'assets' | 'data' | 'customFonts'>
  row: Row | null
  quality: Quality
  /** draw placeholders for empty images / missing photos */
  editor: boolean
  /** decide per element whether to draw it (default: all) */
  filter?: (el: El, index: number) => boolean
  background?: boolean
  /** image element whose whole picture is shown faintly outside its frame (while repositioning) */
  ghost?: string
  /** when the face has nothing on it, draw grey hatching with this label (previews only) */
  emptyLabel?: string
}

export const isDynamic = (el: El) => el.type === 'text' || el.type === 'qr' || el.type === 'photo'

export function isVisible(el: El, row: Row | null) {
  return !el.hidden && evalCondition(el.condition, row)
}

export function drawFace(ctx: CanvasRenderingContext2D, face: Face, tagW: number, tagH: number, o: RenderOpts) {
  if (o.background !== false) {
    ctx.fillStyle = face.background
    ctx.fillRect(-20, -20, tagW + 40, tagH + 40)
  }
  if (o.emptyLabel && !face.elements.some((el) => isVisible(el, o.row))) emptyHatch(ctx, tagW, tagH, o.emptyLabel)
  face.elements.forEach((el, i) => {
    if (!isVisible(el, o.row)) return
    if (o.filter && !o.filter(el, i)) return
    drawElement(ctx, el, o)
  })
}

/** grey diagonal hatching with a big label, marking a face that has no design yet */
export function emptyHatch(ctx: CanvasRenderingContext2D, w: number, h: number, label: string) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  ctx.fillStyle = '#f2f4f6'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#dde1e6'
  ctx.lineWidth = Math.max(w, h) / 160
  const step = Math.max(w, h) / 22
  ctx.beginPath()
  for (let x = -h; x < w; x += step) {
    ctx.moveTo(x, h)
    ctx.lineTo(x + h, 0)
  }
  ctx.stroke()
  ctx.fillStyle = '#8b95a1'
  ctx.font = `600 ${Math.min(w, h) * 0.22}px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, w / 2, h / 2)
  ctx.restore()
}

export function elementMatrix(el: El): DOMMatrix {
  return new DOMMatrix()
    .translate(el.x + el.w / 2, el.y + el.h / 2)
    .rotate(el.rotation)
    .translate(-el.w / 2, -el.h / 2)
}

export function drawElement(ctx: CanvasRenderingContext2D, el: El, o: RenderOpts) {
  ctx.save()
  ctx.transform(...(matArgs(elementMatrix(el))))
  ctx.globalAlpha *= el.opacity
  switch (el.type) {
    case 'shape':
      drawShape(ctx, el)
      break
    case 'image':
      drawImageEl(ctx, el, o)
      break
    case 'photo':
      drawPhoto(ctx, el, o)
      break
    case 'text':
      drawText(ctx, el, o)
      break
    case 'qr':
      drawQr(ctx, el, o)
      break
  }
  ctx.restore()
}

const matArgs = (m: DOMMatrix): [number, number, number, number, number, number] => [m.a, m.b, m.c, m.d, m.e, m.f]

export function roundRectPath(ctx: CanvasRenderingContext2D | Path2D, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  if ('beginPath' in ctx) ctx.beginPath()
  if (rr <= 0) {
    ctx.rect(0, 0, w, h)
    return
  }
  ctx.moveTo(rr, 0)
  ctx.arcTo(w, 0, w, h, rr)
  ctx.arcTo(w, h, 0, h, rr)
  ctx.arcTo(0, h, 0, 0, rr)
  ctx.arcTo(0, 0, w, 0, rr)
  ctx.closePath()
}

function drawShape(ctx: CanvasRenderingContext2D, el: ShapeEl) {
  if (el.shape === 'ellipse') {
    ctx.beginPath()
    ctx.ellipse(el.w / 2, el.h / 2, Math.max(0, el.w / 2), Math.max(0, el.h / 2), 0, 0, Math.PI * 2)
  } else roundRectPath(ctx, el.w, el.h, el.radius)
  if (el.fill) {
    ctx.fillStyle = el.fill
    ctx.fill()
  }
  if (el.stroke && el.strokeWidth > 0) {
    ctx.strokeStyle = el.stroke
    ctx.lineWidth = el.strokeWidth
    ctx.stroke()
  }
}

/** where the picture lands inside its frame, in frame coordinates */
export function imageRect(srcW: number, srcH: number, w: number, h: number, fit: 'cover' | 'contain', zoom = 1, ox = 0, oy = 0) {
  const base = fit === 'cover' ? Math.max(w / srcW, h / srcH) : Math.min(w / srcW, h / srcH)
  const s = base * zoom
  const dw = srcW * s
  const dh = srcH * s
  return { x: (w - dw) / 2 + ox, y: (h - dh) / 2 + oy, w: dw, h: dh }
}

function placeholder(ctx: CanvasRenderingContext2D, w: number, h: number, label: string) {
  // near-opaque so the label stays readable on top of a busy background
  ctx.fillStyle = 'rgba(242,244,246,0.92)'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(139,149,161,0.8)'
  ctx.lineWidth = 0.3
  ctx.setLineDash([1, 1])
  ctx.strokeRect(0, 0, w, h)
  ctx.setLineDash([])
  ctx.fillStyle = '#6b7684'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = Math.max(2, Math.min(w, h) / 6)
  ctx.font = `600 ${size}px sans-serif`
  const fit = (w * 0.86) / ctx.measureText(label).width
  if (fit < 1) {
    size = Math.max(1.5, size * fit)
    ctx.font = `600 ${size}px sans-serif`
  }
  ctx.fillText(label, w / 2, h / 2)
}

function drawImageEl(ctx: CanvasRenderingContext2D, el: ImageEl, o: RenderOpts) {
  const img = getImage(el.assetId)
  if (!img || !el.assetId) {
    if (o.editor) placeholder(ctx, el.w, el.h, s.defaults.phImage)
    return
  }
  const src = processed(el.assetId, img, el.adjust, o.quality)
  const r = imageRect(img.naturalWidth, img.naturalHeight, el.w, el.h, el.fit, el.zoom, el.offsetX, el.offsetY)
  if (o.ghost === el.id) {
    ctx.save()
    ctx.globalAlpha *= 0.35
    ctx.drawImage(src, r.x, r.y, r.w, r.h)
    ctx.restore()
  }
  ctx.save()
  roundRectPath(ctx, el.w, el.h, el.radius)
  ctx.clip()
  ctx.drawImage(src, r.x, r.y, r.w, r.h)
  ctx.restore()
}

export function photoAssetId(o: Pick<RenderOpts, 'project' | 'row'>): string | null {
  const col = o.project.data.photoColumn
  if (!col || !o.row) return null
  const v = o.row[col]
  if (!v) return null
  return o.project.data.photos[normalizeFileKey(v)] ?? null
}

function drawPhoto(ctx: CanvasRenderingContext2D, el: PhotoEl, o: RenderOpts) {
  const id = photoAssetId(o)
  const img = getImage(id)
  if (!img) {
    if (o.editor) placeholder(ctx, el.w, el.h, s.defaults.phPhoto)
    return
  }
  const r = imageRect(img.naturalWidth, img.naturalHeight, el.w, el.h, el.fit)
  ctx.save()
  roundRectPath(ctx, el.w, el.h, el.radius)
  ctx.clip()
  ctx.drawImage(img, r.x, r.y, r.w, r.h)
  ctx.restore()
}

export interface TextRender {
  font: LoadedFont
  layout: TextLayout
  content: string
}

export function textFor(el: TextEl, o: Pick<RenderOpts, 'project' | 'row'>): TextRender | null {
  const font = getFont(el.fontFamily, el.fontWeight, o.project.customFonts)
  if (!font) {
    void loadFont(el.fontFamily, el.fontWeight, o.project.customFonts)
    return null
  }
  const content = fillTemplate(el.text, o.row)
  return { font, content, layout: layoutText(font, content, el) }
}

const supportsLetterSpacing = typeof CanvasRenderingContext2D !== 'undefined' && 'letterSpacing' in CanvasRenderingContext2D.prototype

function drawText(ctx: CanvasRenderingContext2D, el: TextEl, o: RenderOpts) {
  const t = textFor(el, o)
  if (!t) return
  const { layout, font } = t
  ctx.fillStyle = el.color
  ctx.font = `${layout.sizeMm}px "${font.cssName}"`
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string; fontKerning?: string }
  c.fontKerning = 'normal'
  for (const line of layout.lines) {
    if (!line.text) continue
    if (!layout.trackingMm) {
      ctx.fillText(line.text, line.x, line.baseline)
    } else if (supportsLetterSpacing) {
      c.letterSpacing = `${layout.trackingMm}px`
      ctx.fillText(line.text, line.x, line.baseline)
      c.letterSpacing = '0px'
    } else {
      let x = line.x
      for (const ch of line.text) {
        ctx.fillText(ch, x, line.baseline)
        x += ctx.measureText(ch).width + layout.trackingMm
      }
    }
  }
}

function drawQr(ctx: CanvasRenderingContext2D, el: QrEl, o: RenderOpts) {
  const text = fillTemplate(el.text, o.row)
  if (!text.trim()) {
    if (o.editor) placeholder(ctx, el.w, el.h, s.defaults.phQrEmpty)
    return
  }
  const m = qrMatrix(text)
  const side = Math.min(el.w, el.h)
  const x0 = (el.w - side) / 2
  const y0 = (el.h - side) / 2
  if (el.background) {
    ctx.fillStyle = el.background
    ctx.fillRect(0, 0, el.w, el.h)
  }
  if (!m) {
    if (o.editor) placeholder(ctx, el.w, el.h, s.defaults.phQrLong)
    return
  }
  const n = m.length
  const cell = side / n
  ctx.fillStyle = el.color
  for (const [r, c, len] of qrRuns(m)) {
    // tiny overlap avoids hairline gaps between modules on screen
    ctx.fillRect(x0 + c * cell, y0 + r * cell, len * cell + 0.01, cell + 0.01)
  }
}

/** which fonts / images a set of faces needs */
export function collectNeeds(faces: Face[], project: Pick<Project, 'data'>, rows: (Row | null)[]) {
  const fonts = new Map<string, { family: string; weight: number }>()
  const images = new Set<string>()
  for (const f of faces)
    for (const el of f.elements) {
      if (el.type === 'text') fonts.set(`${el.fontFamily}-${el.fontWeight}`, { family: el.fontFamily, weight: el.fontWeight })
      if (el.type === 'image' && el.assetId) images.add(el.assetId)
    }
  const col = project.data.photoColumn
  if (col && faces.some((f) => f.elements.some((e) => e.type === 'photo')))
    for (const r of rows) {
      const v = r?.[col]
      const id = v ? project.data.photos[normalizeFileKey(v)] : undefined
      if (id) images.add(id)
    }
  return { fonts: [...fonts.values()], images }
}
