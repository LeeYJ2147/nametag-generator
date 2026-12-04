import { s } from '../i18n'
// PDF output. Static parts of each face (background, shapes, pictures) are
// rendered once at print resolution and reused for every person; text, QR
// codes and photos are drawn per person (text as real, embedded font text).
import { fontkitInstance as fontkit } from './fontkitShim'
import {
  PDFDocument,
  StandardFonts,
  clip,
  closePath,
  concatTransformationMatrix,
  endPath,
  lineTo,
  moveTo,
  appendBezierCurve,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setCharacterSpacing,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import type { El, Face, Project, Row, TextEl } from '../model/types'
import { decodeAll, getImage } from './assets'
import { loadFont, type LoadedFont } from './fonts'
import { type Mat, type Rect } from './geom'
import { buildPlan, faceCount, type Placement, type Plan, type Slot } from './imposition'
import { qrMatrix, qrRuns } from './qr'
import { collectNeeds, drawFace, elementMatrix, imageRect, isDynamic, isVisible, photoAssetId, textFor } from './render'
import { fillTemplate } from './template'
import { guideSteps, type Warning } from './output'

const PT = 72 / 25.4

export interface ExportResult {
  bytes: Uint8Array
  pages: number
  warnings: Warning[]
}

function hex(c: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim())
  const n = m ? parseInt(m[1], 16) : 0
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

const tick = () => new Promise((r) => setTimeout(r, 0))

function cm(page: PDFPage, m: Mat | DOMMatrix) {
  const a = Array.isArray(m) ? m : [m.a, m.b, m.c, m.d, m.e, m.f]
  page.pushOperators(concatTransformationMatrix(a[0], a[1], a[2], a[3], a[4], a[5]))
}

function clipRect(page: PDFPage, r: Rect) {
  page.pushOperators(rectangle(r.x, r.y, r.w, r.h), clip(), endPath())
}

function clipRoundRect(page: PDFPage, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  if (rr <= 0) return clipRect(page, { x: 0, y: 0, w, h })
  const k = rr * 0.5523
  page.pushOperators(
    moveTo(rr, 0),
    lineTo(w - rr, 0),
    appendBezierCurve(w - rr + k, 0, w, rr - k, w, rr),
    lineTo(w, h - rr),
    appendBezierCurve(w, h - rr + k, w - rr + k, h, w - rr, h),
    lineTo(rr, h),
    appendBezierCurve(rr - k, h, 0, h - rr + k, 0, h - rr),
    lineTo(0, rr),
    appendBezierCurve(0, rr - k, rr - k, 0, rr, 0),
    closePath(),
    clip(),
    endPath(),
  )
}

/** draw an image into a y-down rect */
function imageAt(page: PDFPage, img: PDFImage, x: number, y: number, w: number, h: number, opacity = 1) {
  page.pushOperators(pushGraphicsState())
  cm(page, [1, 0, 0, -1, x, y + h])
  page.drawImage(img, { x: 0, y: 0, width: w, height: h, opacity })
  page.pushOperators(popGraphicsState())
}

/** text at a y-down baseline position */
function textAt(page: PDFPage, s: string, font: PDFFont, size: number, x: number, baseline: number, color: string, opacity: number, tracking = 0) {
  page.pushOperators(pushGraphicsState())
  cm(page, [1, 0, 0, -1, x, baseline])
  if (tracking) page.pushOperators(setCharacterSpacing(tracking))
  page.drawText(s, { x: 0, y: 0, size, font, color: hex(color), opacity })
  page.pushOperators(popGraphicsState())
}

function canvasToBytes(c: HTMLCanvasElement, type: 'image/jpeg' | 'image/png'): Promise<Uint8Array> {
  return new Promise((res, rej) =>
    c.toBlob(
      async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error('canvas export failed'))),
      type,
      0.92,
    ),
  )
}

interface Ctx {
  pdf: PDFDocument
  p: Project
  plan: Plan
  faces: Face[]
  dpi: number
  fonts: Map<string, PDFFont>
  rasters: Map<string, PDFImage | null>
  photos: Map<string, PDFImage>
}

// Fonts are embedded whole: pdf-lib's subsetting drops Hangul glyphs (checked with Pretendard).
async function embedFont(c: Ctx, f: LoadedFont): Promise<PDFFont> {
  let pf = c.fonts.get(f.key)
  if (!pf) {
    pf = await c.pdf.embedFont(f.bytes, { subset: false })
    c.fonts.set(f.key, pf)
  }
  return pf
}

/** split a face into layers: runs of static elements become one picture */
function layers(face: Face, row: Row): (El[] | El)[] {
  const out: (El[] | El)[] = [[]]
  for (const el of face.elements) {
    if (!isVisible(el, row)) continue
    if (isDynamic(el)) out.push(el)
    else {
      const last = out[out.length - 1]
      if (Array.isArray(last)) last.push(el)
      else out.push([el])
    }
  }
  return out
}

async function rasterRun(c: Ctx, face: Face, run: El[], first: boolean): Promise<PDFImage | null> {
  const key = `${face.id}|${first ? 'bg' : ''}|${run.map((e) => e.id).join(',')}`
  if (c.rasters.has(key)) return c.rasters.get(key)!
  const white = /^#?f{6}$/i.test(face.background)
  if (!run.length && (!first || white)) {
    c.rasters.set(key, null)
    return null
  }
  const { width: W, height: H } = c.p.spec
  const b = c.plan.bleed
  const s = c.dpi / 25.4
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil((W + 2 * b) * s)
  canvas.height = Math.ceil((H + 2 * b) * s)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(s, 0, 0, s, b * s, b * s)
  const ids = new Set(run.map((e) => e.id))
  drawFace(ctx, face, W, H, {
    project: c.p,
    row: null,
    quality: 'full',
    editor: false,
    background: first,
    filter: (el) => ids.has(el.id),
  })
  const opaque = first
  const bytes = await canvasToBytes(canvas, opaque ? 'image/jpeg' : 'image/png')
  const img = opaque ? await c.pdf.embedJpg(bytes) : await c.pdf.embedPng(bytes)
  c.rasters.set(key, img)
  return img
}

async function photoImage(c: Ctx, assetId: string, w: number, h: number, fit: 'cover' | 'contain'): Promise<PDFImage | null> {
  const key = `${assetId}|${w}|${h}|${fit}`
  const hit = c.photos.get(key)
  if (hit) return hit
  const img = getImage(assetId)
  if (!img) return null
  const s = c.dpi / 25.4
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * s)
  canvas.height = Math.ceil(h * s)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(s, 0, 0, s, 0, 0)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  const r = imageRect(img.naturalWidth, img.naturalHeight, w, h, fit)
  ctx.drawImage(img, r.x, r.y, r.w, r.h)
  const pi = await c.pdf.embedJpg(await canvasToBytes(canvas, 'image/jpeg'))
  c.photos.set(key, pi)
  return pi
}

async function drawDynamic(c: Ctx, page: PDFPage, el: El, row: Row) {
  page.pushOperators(pushGraphicsState())
  cm(page, elementMatrix(el))
  if (el.type === 'text') {
    const t = textFor(el as TextEl, { project: c.p, row })
    if (t) {
      const pf = await embedFont(c, t.font)
      for (const line of t.layout.lines)
        if (line.text) textAt(page, line.text, pf, t.layout.sizeMm, line.x, line.baseline, el.color, el.opacity, t.layout.trackingMm)
    }
  } else if (el.type === 'qr') {
    const qrText = fillTemplate(el.text, row)
    const m = qrText.trim() ? qrMatrix(qrText) : null
    if (el.background) page.drawRectangle({ x: 0, y: 0, width: el.w, height: el.h, color: hex(el.background), opacity: el.opacity })
    if (m) {
      const s = Math.min(el.w, el.h)
      const cell = s / m.length
      const x0 = (el.w - s) / 2
      const y0 = (el.h - s) / 2
      for (const [r, col, len] of qrRuns(m))
        page.drawRectangle({ x: x0 + col * cell, y: y0 + r * cell, width: len * cell, height: cell, color: hex(el.color), opacity: el.opacity })
    }
  } else if (el.type === 'photo') {
    const id = photoAssetId({ project: c.p, row })
    const img = id ? await photoImage(c, id, el.w, el.h, el.fit) : null
    if (img) {
      clipRoundRect(page, el.w, el.h, el.radius)
      imageAt(page, img, 0, 0, el.w, el.h, el.opacity)
    }
  }
  page.pushOperators(popGraphicsState())
}

async function drawPlacement(c: Ctx, page: PDFPage, pl: Placement, row: Row) {
  const face = c.faces[pl.face]
  if (!face) return
  const { width: W, height: H } = c.p.spec
  const b = c.plan.bleed
  page.pushOperators(pushGraphicsState())
  clipRect(page, pl.clip)
  cm(page, pl.m)
  let first = true
  for (const layer of layers(face, row)) {
    if (Array.isArray(layer)) {
      const img = await rasterRun(c, face, layer, first)
      if (img) imageAt(page, img, -b, -b, W + 2 * b, H + 2 * b)
    } else await drawDynamic(c, page, layer, row)
    first = false
  }
  page.pushOperators(popGraphicsState())
}

// ---- marks -----------------------------------------------------------------

const MARK = rgb(0.35, 0.35, 0.35)

function segHitsRect(x1: number, y1: number, x2: number, y2: number, r: Rect) {
  const minX = Math.min(x1, x2)
  const maxX = Math.max(x1, x2)
  const minY = Math.min(y1, y2)
  const maxY = Math.max(y1, y2)
  return maxX > r.x + 0.05 && minX < r.x + r.w - 0.05 && maxY > r.y + 0.05 && minY < r.y + r.h - 0.05
}

function drawMarks(page: PDFPage, slots: Slot[], sheet: Project['sheet'], plan: Plan) {
  const boxes = slots.flatMap((s) => s.placements.map((p) => p.box))
  const blockers = slots.map((s) => s.rect)
  const line = (x1: number, y1: number, x2: number, y2: number, dash?: number[], thickness = 0.12, color = MARK) =>
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color, dashArray: dash })
  const free = (x1: number, y1: number, x2: number, y2: number) =>
    !blockers.some((r) => segHitsRect(x1, y1, x2, y2, r)) &&
    Math.min(x1, x2) >= -0.01 && Math.min(y1, y2) >= -0.01 && Math.max(x1, x2) <= plan.pageW + 0.01 && Math.max(y1, y2) <= plan.pageH + 0.01

  if (sheet.cutMarks === 'outline' || sheet.cutMarks === 'both') {
    for (const r of boxes) page.drawRectangle({ x: r.x, y: r.y, width: r.w, height: r.h, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.1 })
  }
  if (sheet.cutMarks === 'corners' || sheet.cutMarks === 'both') {
    const L = 4
    const G = 1
    for (const r of boxes) {
      for (const [cx, cy, sx, sy] of [
        [r.x, r.y, -1, -1],
        [r.x + r.w, r.y, 1, -1],
        [r.x, r.y + r.h, -1, 1],
        [r.x + r.w, r.y + r.h, 1, 1],
      ]) {
        // horizontal mark extends outward along x, vertical along y
        for (let len = L; len >= 1.5; len -= 0.5) {
          const hx1 = cx + sx * G
          const hx2 = cx + sx * (G + len)
          if (free(hx1, cy, hx2, cy)) {
            line(hx1, cy, hx2, cy)
            break
          }
        }
        for (let len = L; len >= 1.5; len -= 0.5) {
          const vy1 = cy + sy * G
          const vy2 = cy + sy * (G + len)
          if (free(cx, vy1, cx, vy2)) {
            line(cx, vy1, cx, vy2)
            break
          }
        }
      }
    }
    // cut guides at the paper edge for every cut line (handy with a paper cutter)
    const xs = [...new Set(boxes.flatMap((r) => [r.x, r.x + r.w]).map((v) => +v.toFixed(2)))]
    const ys = [...new Set(boxes.flatMap((r) => [r.y, r.y + r.h]).map((v) => +v.toFixed(2)))]
    const top = Math.min(...blockers.map((r) => r.y))
    const bottom = Math.max(...blockers.map((r) => r.y + r.h))
    const left = Math.min(...blockers.map((r) => r.x))
    const right = Math.max(...blockers.map((r) => r.x + r.w))
    for (const x of xs) {
      if (top > 3) line(x, Math.max(0.5, top - 6), x, top - 1.5)
      if (plan.pageH - bottom > 3) line(x, bottom + 1.5, x, Math.min(plan.pageH - 0.5, bottom + 6))
    }
    for (const y of ys) {
      if (left > 3) line(Math.max(0.5, left - 6), y, left - 1.5, y)
      if (plan.pageW - right > 3) line(right + 1.5, y, Math.min(plan.pageW - 0.5, right + 6), y)
    }
  }
  if (sheet.foldMarks) {
    for (const s of slots) {
      if (!s.fold) continue
      const [x1, y1, x2, y2] = s.fold
      line(x1, y1, x2, y2, [1.5, 1.5], 0.12, rgb(0.6, 0.6, 0.6))
    }
  }
}

// ---- guide & test pages -----------------------------------------------------

async function uiFonts(pdf: PDFDocument) {
  const [r, b] = await Promise.all([loadFont('Pretendard', 400, []), loadFont('Pretendard', 700, [])])
  if (!r || !b) return { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) }
  return { regular: await pdf.embedFont(r.bytes, { subset: false }), bold: await pdf.embedFont(b.bytes, { subset: false }) }
}

function newPage(pdf: PDFDocument, plan: Plan) {
  const page = pdf.addPage([plan.pageW * PT, plan.pageH * PT])
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(PT, 0, 0, -PT, 0, plan.pageH * PT))
  return page
}
const endPage = (page: PDFPage) => page.pushOperators(popGraphicsState())

async function guidePage(pdf: PDFDocument, p: Project, plan: Plan, total: number) {
  const f = await uiFonts(pdf)
  const page = newPage(pdf, plan)
  const ink = '#111111'
  textAt(page, s.pdf.guideTitle, f.bold, 8, 20, 30, ink, 1)
  textAt(page, s.pdf.guideSummary(p.name, total, p.spec.width, p.spec.height), f.regular, 4, 20, 40, '#555555', 1)
  guideSteps(p).forEach((t, i) => textAt(page, `${i + 1}. ${t}`, f.regular, 4.2, 20, 56 + i * 9, ink, 1))
  // ruler for checking the print scale
  const y = 56 + guideSteps(p).length * 9 + 14
  page.drawLine({ start: { x: 20, y }, end: { x: 120, y }, thickness: 0.3, color: rgb(0, 0, 0) })
  for (let i = 0; i <= 10; i++) page.drawLine({ start: { x: 20 + i * 10, y: y - (i % 5 ? 2 : 4) }, end: { x: 20 + i * 10, y }, thickness: 0.2, color: rgb(0, 0, 0) })
  textAt(page, s.pdf.ruler, f.regular, 3.6, 20, y + 8, '#555555', 1)
  endPage(page)
}

async function testPlacement(page: PDFPage, pl: Placement, label: string, f: { regular: PDFFont; bold: PDFFont }, W: number, H: number) {
  page.pushOperators(pushGraphicsState())
  cm(page, pl.m)
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 0.3 })
  const short = Math.min(W, H)
  arrowUpSimple(page, W / 2, H * 0.12, short * 0.18)
  const size = short * 0.16
  const w = f.bold.widthOfTextAtSize(label, size)
  textAt(page, label, f.bold, size, (W - w) / 2, H * 0.62, '#111111', 1)
  const hint = s.pdf.arrowHint
  const hs = short * 0.07
  textAt(page, hint, f.regular, hs, (W - f.regular.widthOfTextAtSize(hint, hs)) / 2, H * 0.85, '#555555', 1)
  page.pushOperators(popGraphicsState())
}

/** triangle + stem pointing to y = top (y-down space), drawn with plain rectangles and a path */
function arrowUpSimple(page: PDFPage, cx: number, top: number, size: number) {
  const color = rgb(0.1, 0.1, 0.1)
  page.drawRectangle({ x: cx - size * 0.12, y: top + size * 0.5, width: size * 0.24, height: size * 0.7, color })
  page.pushOperators(pushGraphicsState())
  page.pushOperators(moveTo(cx, top), lineTo(cx + size / 2, top + size * 0.6), lineTo(cx - size / 2, top + size * 0.6), closePath(), clip(), endPath())
  page.drawRectangle({ x: cx - size / 2, y: top, width: size, height: size * 0.6, color })
  page.pushOperators(popGraphicsState())
}

// ---- main -------------------------------------------------------------------

export async function buildPdf(
  p: Project,
  rows: Row[],
  opts: { test?: boolean; onProgress?: (done: number, total: number) => void } = {},
): Promise<ExportResult> {
  const plan = buildPlan(p.spec, p.sheet)
  const perPage = plan.front.length
  if (!perPage) throw new Error(s.pdf.noFit)
  const faces = p.faces.slice(0, faceCount(p.spec))

  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(p.name)
  pdf.setCreator(s.pdf.creator)

  if (opts.test) {
    const f = await uiFonts(pdf)
    const { width: W, height: H } = p.spec
    const front = newPage(pdf, plan)
    for (let i = 0; i < perPage; i++)
      for (const pl of plan.front[i].placements) await testPlacement(front, pl, `${pl.face === 0 ? s.pdf.front : s.pdf.back} ${i + 1}`, f, W, H)
    drawMarks(front, plan.front, p.sheet, plan)
    endPage(front)
    if (plan.back) {
      const back = newPage(pdf, plan)
      for (let i = 0; i < perPage; i++) await testPlacement(back, plan.back[i].placements[0], `${s.pdf.back} ${i + 1}`, f, W, H)
      endPage(back)
    }
    return { bytes: await pdf.save(), pages: pdf.getPageCount(), warnings: [] }
  }

  const needs = collectNeeds(faces, p, rows)
  const loadedFonts = await Promise.all(needs.fonts.map((f) => loadFont(f.family, f.weight, p.customFonts)))
  if (loadedFonts.some((f) => !f)) throw new Error(s.pdf.fontFailed)
  await decodeAll(p.assets, needs.images)

  const c: Ctx = { pdf, p, plan, faces, dpi: p.sheet.dpi, fonts: new Map(), rasters: new Map(), photos: new Map() }
  const total = rows.length
  const pages = Math.ceil(total / perPage)
  if (p.sheet.guidePage) await guidePage(pdf, p, plan, total)

  for (let pg = 0; pg < pages; pg++) {
    const chunk = rows.slice(pg * perPage, (pg + 1) * perPage)
    const front = newPage(pdf, plan)
    for (let i = 0; i < chunk.length; i++) for (const pl of plan.front[i].placements) await drawPlacement(c, front, pl, chunk[i])
    drawMarks(front, plan.front.slice(0, chunk.length), p.sheet, plan)
    endPage(front)
    if (plan.back) {
      const back = newPage(pdf, plan)
      for (let i = 0; i < chunk.length; i++) await drawPlacement(c, back, plan.back[i].placements[0], chunk[i])
      endPage(back)
    }
    opts.onProgress?.(pg + 1, pages)
    await tick()
  }
  return { bytes: await pdf.save(), pages: pdf.getPageCount(), warnings: [] }
}
