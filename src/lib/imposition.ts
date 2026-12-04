// Imposition: where each face of each tag goes on the printed page.
//
// Every face is drawn in its own "tag-local" coordinates (0..W, 0..H, y down).
// A placement is the matrix from tag-local to page coordinates.
//
// Back face rule: let M be how the back appears to someone who turns the tag
// (spinning left/right = mirror across the vertical centre line,
// flipping top/bottom = mirror across the horizontal centre line).
//   fold:   back = mirror(fold line) ∘ front ∘ M
//   duplex: back = mirror(page flip axis) ∘ front ∘ M
// Two mirrors make a rotation, so the back is never printed mirrored.

import { I, chain, mapRect, mirrorX, mirrorY, mul, translate, type Mat, type Rect } from './geom'
import type { SheetSpec, TagSpec } from '../model/types'

export interface UnitFace {
  face: number
  /** tag-local -> unit */
  m: Mat
  /** tag area in unit coordinates */
  box: Rect
  /** area that may be painted (box + bleed on edges that are cut, not folded) */
  clip: Rect
}

export interface Unit {
  w: number
  h: number
  faces: UnitFace[]
  /** fold line in unit coordinates */
  fold: [number, number, number, number] | null
  /** duplex: the back is printed on the next page */
  duplex: boolean
}

export const isFold = (c: TagSpec['connection']) => c === 'fold-long' || c === 'fold-short'
export const isDuplex = (c: TagSpec['connection']) => c === 'duplex-long' || c === 'duplex-short'
export const faceCount = (spec: TagSpec) => (spec.connection === 'single' ? 1 : 2)

/** How the back face content sits relative to the front, in tag-local coordinates. */
export function backTurn(spec: TagSpec): Mat {
  const { width: W, height: H } = spec
  const turn = spec.flipStyle === 'side' ? mirrorX(W / 2) : mirrorY(H / 2)
  if (!spec.backFlip) return turn
  const r180: Mat = [-1, 0, 0, -1, W, H]
  return mul(turn, r180)
}

/** true when the fold line runs horizontally (front above back) */
export function foldStacked(spec: TagSpec): boolean {
  const longIsHorizontal = spec.width >= spec.height
  return spec.connection === 'fold-long' ? longIsHorizontal : !longIsHorizontal
}

/** effective bleed: limited by the gap so neighbouring tags never overlap */
export function effectiveBleed(spec: TagSpec, sheet: Pick<SheetSpec, 'gapX' | 'gapY'>): number {
  return Math.max(0, Math.min(spec.bleed, sheet.gapX / 2, sheet.gapY / 2))
}

function grow(r: Rect, t: number, ri: number, b: number, l: number): Rect {
  return { x: r.x - l, y: r.y - t, w: r.w + l + ri, h: r.h + t + b }
}

export function buildUnit(spec: TagSpec, bleed: number): Unit {
  const { width: W, height: H } = spec
  const front: Rect = { x: 0, y: 0, w: W, h: H }
  if (!isFold(spec.connection)) {
    return {
      w: W,
      h: H,
      faces: [{ face: 0, m: I, box: front, clip: grow(front, bleed, bleed, bleed, bleed) }],
      fold: null,
      duplex: isDuplex(spec.connection),
    }
  }
  const M = backTurn(spec)
  if (foldStacked(spec)) {
    const back = mul(mirrorY(H), M)
    const backBox: Rect = { x: 0, y: H, w: W, h: H }
    return {
      w: W,
      h: 2 * H,
      faces: [
        { face: 0, m: I, box: front, clip: grow(front, bleed, bleed, 0, bleed) },
        { face: 1, m: back, box: backBox, clip: grow(backBox, 0, bleed, bleed, bleed) },
      ],
      fold: [0, H, W, H],
      duplex: false,
    }
  }
  const back = mul(mirrorX(W), M)
  const backBox: Rect = { x: W, y: 0, w: W, h: H }
  return {
    w: 2 * W,
    h: H,
    faces: [
      { face: 0, m: I, box: front, clip: grow(front, bleed, 0, bleed, bleed) },
      { face: 1, m: back, box: backBox, clip: grow(backBox, bleed, bleed, bleed, 0) },
    ],
    fold: [W, 0, W, H],
    duplex: false,
  }
}

export function pageSize(sheet: SheetSpec): { w: number; h: number } {
  return sheet.landscape ? { w: sheet.paperH, h: sheet.paperW } : { w: sheet.paperW, h: sheet.paperH }
}

export function footprint(unit: Pick<Unit, 'w' | 'h'>, rotated: boolean) {
  return rotated ? { w: unit.h, h: unit.w } : { w: unit.w, h: unit.h }
}

/** unit -> page for a cell whose footprint top-left is (x, y) */
export function cellMatrix(x: number, y: number, unit: Pick<Unit, 'w' | 'h'>, rotated: boolean): Mat {
  // rotated: 90° clockwise, unit (ux, uy) -> (h - uy, ux)
  return rotated ? chain(translate(x, y), [0, 1, -1, 0, unit.h, 0]) : translate(x, y)
}

export interface GridFit {
  rotated: boolean
  cols: number
  rows: number
  count: number
  /** share of the printable area covered by tags */
  usage: number
}

function avail(sheet: SheetSpec) {
  const p = pageSize(sheet)
  return {
    w: p.w - sheet.margin.left - sheet.margin.right,
    h: p.h - sheet.margin.top - sheet.margin.bottom,
  }
}

const fitCount = (space: number, size: number, gap: number) =>
  size <= 0 ? 0 : Math.max(0, Math.floor((space + gap + 1e-6) / (size + gap)))

/** "size first": how many fit, with and without rotating */
export function fitOptions(sheet: SheetSpec, unit: Pick<Unit, 'w' | 'h'>): GridFit[] {
  const a = avail(sheet)
  return [false, true].map((rotated) => {
    const f = footprint(unit, rotated)
    const cols = fitCount(a.w, f.w, sheet.gapX)
    const rows = fitCount(a.h, f.h, sheet.gapY)
    const count = cols * rows
    return { rotated, cols, rows, count, usage: a.w * a.h > 0 ? (count * f.w * f.h) / (a.w * a.h) : 0 }
  })
}

export interface CountOption {
  rotated: boolean
  cols: number
  rows: number
  /** scale applied to the tag size to fill the space */
  scale: number
  tagW: number
  tagH: number
}

/** "count first": grids holding exactly n units, with the largest tag size that fits */
export function countOptions(sheet: SheetSpec, spec: TagSpec, n: number): CountOption[] {
  const a = avail(sheet)
  const unit = buildUnit(spec, 0)
  const out: CountOption[] = []
  for (let cols = 1; cols <= n; cols++) {
    if (n % cols) continue
    const rows = n / cols
    for (const rotated of [false, true]) {
      const f = footprint(unit, rotated)
      const s = Math.min((a.w - (cols - 1) * sheet.gapX) / (cols * f.w), (a.h - (rows - 1) * sheet.gapY) / (rows * f.h))
      if (s <= 0) continue
      const s2 = Math.floor(s * spec.width * 10) / 10 / spec.width
      out.push({ rotated, cols, rows, scale: s2, tagW: +(spec.width * s2).toFixed(1), tagH: +(spec.height * s2).toFixed(1) })
    }
  }
  return out.sort((x, y) => y.scale - x.scale).slice(0, 6)
}

/** top-left positions of the grid cells, centred in the printable area */
export function gridCells(sheet: SheetSpec, unit: Pick<Unit, 'w' | 'h'>): { x: number; y: number }[] {
  const a = avail(sheet)
  const f = footprint(unit, sheet.rotateCells)
  const gw = sheet.cols * f.w + (sheet.cols - 1) * sheet.gapX
  const gh = sheet.rows * f.h + (sheet.rows - 1) * sheet.gapY
  const x0 = sheet.margin.left + (a.w - gw) / 2
  const y0 = sheet.margin.top + (a.h - gh) / 2
  const cells: { x: number; y: number }[] = []
  for (let r = 0; r < sheet.rows; r++)
    for (let c = 0; c < sheet.cols; c++) cells.push({ x: x0 + c * (f.w + sheet.gapX), y: y0 + r * (f.h + sheet.gapY) })
  return cells
}

export interface Placement {
  face: number
  /** tag-local -> page */
  m: Mat
  /** page-space clip */
  clip: Rect
  /** page-space cut box of this face */
  box: Rect
}

export interface Slot {
  /** page-space footprint of the whole unit */
  rect: Rect
  placements: Placement[]
  fold: [number, number, number, number] | null
}

export interface Plan {
  pageW: number
  pageH: number
  unit: Unit
  bleed: number
  front: Slot[]
  /** duplex only: slot i on the back page belongs to slot i on the front page */
  back: Slot[] | null
}

/** paper flip used by the printer for duplex */
export function duplexFlip(spec: TagSpec, pageW: number, pageH: number): Mat {
  const longIsVertical = pageH >= pageW
  const aroundVertical = spec.connection === 'duplex-long' ? longIsVertical : !longIsVertical
  return aroundVertical ? mirrorX(pageW / 2) : mirrorY(pageH / 2)
}

/** in "size" mode the grid always holds as many tags as fit */
export function effectiveSheet(spec: TagSpec, sheet: SheetSpec): SheetSpec {
  if (sheet.mode !== 'size') return sheet
  const fit = fitOptions(sheet, buildUnit(spec, 0))[sheet.rotateCells ? 1 : 0]
  return { ...sheet, cols: fit.cols, rows: fit.rows }
}

export function buildPlan(spec: TagSpec, sheetIn: SheetSpec): Plan {
  const sheet = effectiveSheet(spec, sheetIn)
  const bleed = effectiveBleed(spec, sheet)
  const unit = buildUnit(spec, bleed)
  const { w: pageW, h: pageH } = pageSize(sheet)
  const cells = sheet.mode === 'manual' && sheet.cells.length ? sheet.cells : gridCells(sheet, unit)
  const f = footprint(unit, sheet.rotateCells)
  const off = translate(sheet.offsetX, sheet.offsetY)

  const front: Slot[] = cells.map((c) => {
    const cm = mul(off, cellMatrix(c.x, c.y, unit, sheet.rotateCells))
    return {
      rect: mapRect(off, { x: c.x, y: c.y, w: f.w, h: f.h }),
      placements: unit.faces.map((uf) => ({
        face: uf.face,
        m: mul(cm, uf.m),
        clip: mapRect(cm, uf.clip),
        box: mapRect(cm, uf.box),
      })),
      fold: unit.fold ? (lineMap(cm, unit.fold) as Slot['fold']) : null,
    }
  })

  let back: Slot[] | null = null
  if (unit.duplex) {
    const F = mul(translate(sheet.backOffsetX, sheet.backOffsetY), duplexFlip(spec, pageW, pageH))
    const M = backTurn(spec)
    back = cells.map((c) => {
      const cm = cellMatrix(c.x, c.y, unit, sheet.rotateCells) // back ignores the front offset
      const uf = unit.faces[0]
      return {
        rect: mapRect(F, { x: c.x, y: c.y, w: f.w, h: f.h }),
        placements: [
          {
            face: 1,
            m: chain(F, cm, uf.m, M),
            clip: mapRect(mul(F, cm), uf.clip),
            box: mapRect(mul(F, cm), uf.box),
          },
        ],
        fold: null,
      }
    })
  }
  return { pageW, pageH, unit, bleed, front, back }
}

function lineMap(m: Mat, l: [number, number, number, number]) {
  const a = [m[0] * l[0] + m[2] * l[1] + m[4], m[1] * l[0] + m[3] * l[1] + m[5]]
  const b = [m[0] * l[2] + m[2] * l[3] + m[4], m[1] * l[2] + m[3] * l[3] + m[5]]
  return [a[0], a[1], b[0], b[1]]
}

/** true when any slot leaves the page or enters the printer's dead zone */
export function layoutWarnings(plan: Plan): { offPage: boolean; overlap: boolean; tight: boolean } {
  const all = plan.front.map((s) => s.rect)
  const offPage = all.some((r) => r.x < -0.01 || r.y < -0.01 || r.x + r.w > plan.pageW + 0.01 || r.y + r.h > plan.pageH + 0.01)
  const tight = all.some((r) => r.x < 4 || r.y < 4 || r.x + r.w > plan.pageW - 4 || r.y + r.h > plan.pageH - 4)
  let overlap = false
  for (let i = 0; i < all.length && !overlap; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]
      const b = all[j]
      if (a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01) {
        overlap = true
        break
      }
    }
  return { offPage, overlap, tight }
}
