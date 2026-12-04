/** 2D affine matrix in canvas order: x' = a*x + c*y + e, y' = b*x + d*y + f */
export type Mat = [number, number, number, number, number, number]

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const I: Mat = [1, 0, 0, 1, 0, 0]

/** returns m1 ∘ m2 (m2 applied first) */
export function mul(m1: Mat, m2: Mat): Mat {
  const [a1, b1, c1, d1, e1, f1] = m1
  const [a2, b2, c2, d2, e2, f2] = m2
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ]
}

export const chain = (...ms: Mat[]): Mat => ms.reduce((acc, m) => mul(acc, m), I)

export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y]
export const scale = (sx: number, sy = sx): Mat => [sx, 0, 0, sy, 0, 0]

export function rotate(deg: number): Mat {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  // snap to exact values for right angles so tests and PDFs stay clean
  const snap = (v: number) => (Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v)
  return [snap(c), snap(s), snap(-s), snap(c), 0, 0]
}

/** mirror across the vertical line x = cx */
export const mirrorX = (cx: number): Mat => [-1, 0, 0, 1, 2 * cx, 0]
/** mirror across the horizontal line y = cy */
export const mirrorY = (cy: number): Mat => [1, 0, 0, -1, 0, 2 * cy]

export function apply(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/** axis-aligned bounding box of a transformed rect */
export function mapRect(m: Mat, r: Rect): Rect {
  const pts = [
    apply(m, r.x, r.y),
    apply(m, r.x + r.w, r.y),
    apply(m, r.x, r.y + r.h),
    apply(m, r.x + r.w, r.y + r.h),
  ]
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** rotation of a matrix in degrees (0, 90, 180, 270 for our layouts) */
export function matRotation(m: Mat): number {
  const det = m[0] * m[3] - m[1] * m[2]
  const deg = (Math.atan2(m[1], m[0]) * 180) / Math.PI
  return det < 0 ? NaN : ((Math.round(deg) % 360) + 360) % 360
}
