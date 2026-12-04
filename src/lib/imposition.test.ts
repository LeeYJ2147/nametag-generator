import { describe, expect, it } from 'vitest'
import { apply, matRotation, mul, type Mat } from './geom'
import { backTurn, buildPlan, buildUnit, countOptions, fitOptions, gridCells } from './imposition'
import { defaultSheet, defaultSpec } from '../model/defaults'
import type { Connection, FlipStyle, TagSpec } from '../model/types'

const spec = (o: Partial<TagSpec>): TagSpec => ({ ...defaultSpec(), bleed: 0, ...o })
const rel = (back: Mat, front: Mat) => {
  // rotation of the back content relative to the front content
  const lin = (m: Mat): Mat => [m[0], m[1], m[2], m[3], 0, 0]
  const inv = (m: Mat): Mat => {
    const det = m[0] * m[3] - m[1] * m[2]
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, 0, 0]
  }
  return matRotation(mul(inv(lin(front)), lin(back)))
}
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))

describe('fold units', () => {
  it('landscape tag, fold on long edge, lanyard spin: back below, turned 180°', () => {
    const u = buildUnit(spec({ width: 90, height: 60, connection: 'fold-long', flipStyle: 'side' }), 0)
    expect([u.w, u.h]).toEqual([90, 120])
    expect(u.fold).toEqual([0, 60, 90, 60])
    expect(rel(u.faces[1].m, u.faces[0].m)).toBe(180)
    // back top-left corner lands at the bottom-right of the back area
    close(apply(u.faces[1].m, 0, 0), [90, 120])
  })

  it('landscape tag, fold on short edge, lanyard spin: back to the right, upright', () => {
    const u = buildUnit(spec({ width: 90, height: 60, connection: 'fold-short', flipStyle: 'side' }), 0)
    expect([u.w, u.h]).toEqual([180, 60])
    expect(rel(u.faces[1].m, u.faces[0].m)).toBe(0)
    close(apply(u.faces[1].m, 0, 0), [90, 0])
  })

  it('flip top-to-bottom swaps which layout needs the 180° turn', () => {
    const stacked = buildUnit(spec({ connection: 'fold-long', flipStyle: 'up' }), 0)
    const side = buildUnit(spec({ connection: 'fold-short', flipStyle: 'up' }), 0)
    expect(rel(stacked.faces[1].m, stacked.faces[0].m)).toBe(0)
    expect(rel(side.faces[1].m, side.faces[0].m)).toBe(180)
  })

  it('portrait tag: long-edge fold puts back beside the front', () => {
    const u = buildUnit(spec({ width: 60, height: 90, connection: 'fold-long' }), 0)
    expect([u.w, u.h]).toEqual([120, 90])
  })

  it('backFlip adds 180°', () => {
    const u = buildUnit(spec({ connection: 'fold-short', flipStyle: 'side', backFlip: true }), 0)
    expect(rel(u.faces[1].m, u.faces[0].m)).toBe(180)
  })

  it('folding really puts each back point behind the matching front point', () => {
    const combos: [Connection, FlipStyle][] = [
      ['fold-long', 'side'], ['fold-long', 'up'], ['fold-short', 'side'], ['fold-short', 'up'],
    ]
    for (const [connection, flipStyle] of combos) {
      const s = spec({ connection, flipStyle })
      const u = buildUnit(s, 0)
      const [x1, y1, x2] = u.fold!
      const mirror: Mat = x1 === x2 ? [-1, 0, 0, 1, 2 * x1, 0] : [1, 0, 0, -1, 0, 2 * y1]
      const M = backTurn(s)
      for (const p of [[0, 0], [10, 5], [90, 60], [33, 47]]) {
        close(apply(mirror, ...apply(u.faces[1].m, p[0], p[1])), apply(u.faces[0].m, ...apply(M, p[0], p[1])))
      }
      // never mirrored
      const m = u.faces[1].m
      expect(m[0] * m[3] - m[1] * m[2]).toBeGreaterThan(0)
    }
  })

  it('bleed is not added on the fold edge', () => {
    const u = buildUnit(spec({ connection: 'fold-long', flipStyle: 'side' }), 2)
    expect(u.faces[0].clip).toEqual({ x: -2, y: -2, w: 94, h: 62 })
    expect(u.faces[1].clip).toEqual({ x: -2, y: 60, w: 94, h: 62 })
  })
})

describe('duplex', () => {
  const sheet = { ...defaultSheet(), cols: 2, rows: 4, gapX: 0, gapY: 0 }

  it('portrait A4, flip on long edge, lanyard: columns mirror, back upright', () => {
    const plan = buildPlan(spec({ connection: 'duplex-long', flipStyle: 'side' }), sheet)
    const f = plan.front[0].placements[0]
    const b = plan.back![0].placements[0]
    expect(rel(b.m, f.m)).toBe(0)
    expect(b.box.x).toBeCloseTo(210 - f.box.x - f.box.w, 6)
    expect(b.box.y).toBeCloseTo(f.box.y, 6)
  })

  it('portrait A4, flip on short edge, lanyard: rows mirror, back turned 180°', () => {
    const plan = buildPlan(spec({ connection: 'duplex-short', flipStyle: 'side' }), sheet)
    const f = plan.front[0].placements[0]
    const b = plan.back![0].placements[0]
    expect(rel(b.m, f.m)).toBe(180)
    expect(b.box.x).toBeCloseTo(f.box.x, 6)
    expect(b.box.y).toBeCloseTo(297 - f.box.y - f.box.h, 6)
  })

  it('landscape page swaps which edge is long', () => {
    const plan = buildPlan(spec({ connection: 'duplex-long', flipStyle: 'side' }), { ...sheet, landscape: true })
    const f = plan.front[0].placements[0]
    const b = plan.back![0].placements[0]
    expect(b.box.y).toBeCloseTo(210 - f.box.y - f.box.h, 6)
  })
})

describe('grid', () => {
  it('fits 2×4 tags of 90×60 on A4 with 10 mm margins', () => {
    const opts = fitOptions(defaultSheet(), { w: 90, h: 60 })
    expect(opts[0]).toMatchObject({ rotated: false, cols: 2, rows: 4, count: 8 })
    expect(opts[1]).toMatchObject({ rotated: true, cols: 3, rows: 3, count: 9 })
  })

  it('centres the grid', () => {
    const cells = gridCells({ ...defaultSheet(), cols: 2, rows: 4 }, { w: 90, h: 60 })
    expect(cells[0]).toEqual({ x: 15, y: 28.5 })
    expect(cells[7]).toEqual({ x: 105, y: 208.5 })
  })

  it('rotated cells keep the tag inside its footprint', () => {
    const plan = buildPlan(spec({}), { ...defaultSheet(), rotateCells: true, cols: 3, rows: 3 })
    const s = plan.front[0]
    expect(s.placements[0].box).toEqual(s.rect)
    expect(s.rect.w).toBeCloseTo(60)
    expect(s.rect.h).toBeCloseTo(90)
  })

  it('count options give the biggest tag for 8 per page', () => {
    const o = countOptions(defaultSheet(), spec({ width: 90, height: 60 }), 8)
    expect(o[0].cols * o[0].rows).toBe(8)
    expect(o[0].tagW).toBeLessThanOrEqual(95)
    expect(o[0].tagW).toBeGreaterThan(90)
  })
})
