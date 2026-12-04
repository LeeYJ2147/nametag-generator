// Where cut and fold marks go on a printed page. Pure geometry (mm, page origin
// top-left), shared by the PDF and the on-screen page preview so both always match.
import type { Rect } from './geom'
import type { Plan, Slot } from './imposition'
import type { Project } from '../model/types'

export type Seg = [x1: number, y1: number, x2: number, y2: number]

export interface Marks {
  /** thin outline around every tag ("outline" / "both") */
  outlines: Rect[]
  /** short corner ticks plus guides at the paper edge ("corners" / "both") */
  cuts: Seg[]
  /** dashed fold lines */
  folds: Seg[]
}

function segHitsRect(x1: number, y1: number, x2: number, y2: number, r: Rect) {
  const minX = Math.min(x1, x2)
  const maxX = Math.max(x1, x2)
  const minY = Math.min(y1, y2)
  const maxY = Math.max(y1, y2)
  return maxX > r.x + 0.05 && minX < r.x + r.w - 0.05 && maxY > r.y + 0.05 && minY < r.y + r.h - 0.05
}

export function pageMarks(slots: Slot[], sheet: Project['sheet'], plan: Plan): Marks {
  const out: Marks = { outlines: [], cuts: [], folds: [] }
  if (!slots.length) return out
  const boxes = slots.flatMap((s) => s.placements.map((p) => p.box))
  const blockers = slots.map((s) => s.rect)
  // a tick must not run over a tag or off the paper
  const free = (x1: number, y1: number, x2: number, y2: number) =>
    !blockers.some((r) => segHitsRect(x1, y1, x2, y2, r)) &&
    Math.min(x1, x2) >= -0.01 &&
    Math.min(y1, y2) >= -0.01 &&
    Math.max(x1, x2) <= plan.pageW + 0.01 &&
    Math.max(y1, y2) <= plan.pageH + 0.01

  if (sheet.cutMarks === 'outline' || sheet.cutMarks === 'both') out.outlines.push(...boxes)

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
        // horizontal mark extends outward along x, vertical along y; shortened when space is tight
        for (let len = L; len >= 1.5; len -= 0.5) {
          const hx1 = cx + sx * G
          const hx2 = cx + sx * (G + len)
          if (free(hx1, cy, hx2, cy)) {
            out.cuts.push([hx1, cy, hx2, cy])
            break
          }
        }
        for (let len = L; len >= 1.5; len -= 0.5) {
          const vy1 = cy + sy * G
          const vy2 = cy + sy * (G + len)
          if (free(cx, vy1, cx, vy2)) {
            out.cuts.push([cx, vy1, cx, vy2])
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
      if (top > 3) out.cuts.push([x, Math.max(0.5, top - 6), x, top - 1.5])
      if (plan.pageH - bottom > 3) out.cuts.push([x, bottom + 1.5, x, Math.min(plan.pageH - 0.5, bottom + 6)])
    }
    for (const y of ys) {
      if (left > 3) out.cuts.push([Math.max(0.5, left - 6), y, left - 1.5, y])
      if (plan.pageW - right > 3) out.cuts.push([right + 1.5, y, Math.min(plan.pageW - 0.5, right + 6), y])
    }
  }

  if (sheet.foldMarks) for (const s of slots) if (s.fold) out.folds.push(s.fold)
  return out
}
