// Ready-made designs. Each one is drawn from two brand colours, so a team can
// pick its own colours and every template follows. Sizes are worked out from the
// tag size, so the same template fits landscape, portrait and card tags.
import { lang, s } from '../i18n'
import { defaultFamily } from '../lib/fonts'
import { uid } from './defaults'
import type { El, Face, PhotoEl, ShapeEl, TextEl } from './types'
import type { Fields } from './fieldMatch'

export type { Fields }

export interface Brand {
  main: string
  accent: string
}

export const DEFAULT_BRAND: Brand = { main: '#3182f6', accent: '#f5a524' }

export const INK = '#191f28'
export const SUB = '#4e5968'
export const PAPER = '#ffffff'

// ---- colour maths ---------------------------------------------------------------

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')
export const normHex = (hex: string) => toHex(...rgb(hex))

/** a toward b by t (0..1) */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a)
  const y = rgb(b)
  return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t)
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** white letters where they read well, dark letters on light colours */
export const onColor = (bg: string) => (contrast(bg, PAPER) >= 2.6 ? PAPER : INK)

/** colours with a clear hue (not white, black or grey) */
function isChromatic(hex: string): boolean {
  const [r, g, b] = rgb(hex)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return max - min > 28 && max > 30 && min < 245
}

/** every colour a template uses, named by its job */
export function roles(b: Brand) {
  const main = normHex(b.main)
  const accent = normHex(b.accent)
  return {
    main,
    mainDeep: mix(main, '#000000', 0.3),
    mainSoft: mix(main, PAPER, 0.8),
    mainPale: mix(main, PAPER, 0.92),
    // the main colour used as letters on white: a light brand colour is darkened so it stays readable
    mainText: contrast(main, PAPER) >= 3 ? main : mix(main, '#000000', 0.45),
    onMain: onColor(main),
    onDeep: onColor(mix(main, '#000000', 0.3)),
    accent,
    accentSoft: mix(accent, PAPER, 0.8),
    onAccent: onColor(accent),
  }
}
export type Roles = ReturnType<typeof roles>
const MAIN_ROLES = ['main', 'mainDeep', 'mainSoft', 'mainPale', 'mainText'] as const
const ACCENT_ROLES = ['accent', 'accentSoft'] as const

// ---- building blocks -------------------------------------------------------------

const r1 = (v: number) => Math.round(v * 10) / 10

const elBase = (name: string, x: number, y: number, w: number, h: number) => ({
  id: uid(),
  name,
  x: r1(x),
  y: r1(y),
  w: r1(w),
  h: r1(h),
  rotation: 0,
  opacity: 1,
  locked: false,
  hidden: false,
  condition: null,
})

export function rect(name: string, x: number, y: number, w: number, h: number, fill: string | null, o: Partial<Pick<ShapeEl, 'radius' | 'stroke' | 'strokeWidth' | 'shape'>> = {}): ShapeEl {
  return { ...elBase(name, x, y, w, h), type: 'shape', shape: o.shape ?? 'rect', fill, radius: o.radius ?? 0, stroke: o.stroke ?? null, strokeWidth: o.strokeWidth ?? 0.3 }
}
export const circle = (name: string, cx: number, cy: number, r: number, fill: string) => rect(name, cx - r, cy - r, 2 * r, 2 * r, fill, { shape: 'ellipse' })

interface TextOpts {
  color: string
  weight?: number
  align?: TextEl['align']
  size?: number
  tracking?: number
  family?: string
  lines?: number
}
/** one line of text that shrinks to fit its box */
export function text(name: string, content: string, x: number, y: number, w: number, h: number, o: TextOpts): TextEl {
  const lines = o.lines ?? 1
  return {
    ...elBase(name, x, y, w, h),
    type: 'text',
    text: content,
    fontFamily: o.family ?? defaultFamily(),
    fontWeight: o.weight ?? 500,
    // a box h mm tall holds about 2.2·h pt of one line; leave a little air
    fontSize: o.size ?? Math.max(6, Math.round((h / lines) * 2.05)),
    color: o.color,
    align: o.align ?? 'center',
    valign: 'middle',
    tracking: o.tracking ?? 0,
    lineHeight: 1.2,
    wrap: lines > 1 ? 'word' : 'none',
    maxLines: lines,
    autoShrink: true,
    minFontSize: 5,
  }
}

function photo(x: number, y: number, w: number, h: number, round: boolean): PhotoEl {
  return { ...elBase(s.defaults.photo, x, y, w, h), type: 'photo', radius: round ? Math.min(w, h) / 2 : 1.5, fit: 'cover' }
}

/** the face for formal templates (frame, academic, laurel): a serif for Korean, the default face elsewhere */
export const serif = () => (!__OFFLINE__ && lang === 'ko' ? 'NanumMyeongjo' : defaultFamily())

// ---- the templates ---------------------------------------------------------------

export interface Ctx {
  W: number
  H: number
  /** shapes that touch the edge run this far past it, so an off cut shows no white line */
  b: number
  c: Roles
  f: Fields
  /** shortest side */
  u: number
  land: boolean
}

export const tok = (col: string | null) => (col ? `{${col}}` : '')

/** name / org / title stacked in a box; the name gets most of the height */
export function stack(
  cx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { align?: TextEl['align']; name: string; org: string; title: string; orgFirst?: boolean; nameFamily?: string; nameWeight?: number; orgWeight?: number; orgTracking?: number },
): El[] {
  const { f } = cx
  const parts = (o.orgFirst !== false ? ['org', 'name', 'title'] : ['name', 'org', 'title']).filter((k) => f[k as keyof Fields]) as (keyof Fields)[]
  const weight = (k: keyof Fields) => (k === 'name' ? 2.3 : 1)
  const total = parts.reduce((a, k) => a + weight(k), 0) || 1
  let at = y
  return parts.map((k) => {
    const hh = (h * weight(k)) / total
    const el =
      k === 'name'
        ? text(f.name!, tok(f.name), x, at, w, hh, { color: o.name, weight: o.nameWeight ?? 700, align: o.align, family: o.nameFamily })
        : text(f[k]!, tok(f[k]), x, at + hh * 0.12, w, hh * 0.76, {
            color: k === 'org' ? o.org : o.title,
            weight: k === 'org' ? (o.orgWeight ?? 600) : 500,
            align: o.align,
            tracking: k === 'org' ? (o.orgTracking ?? 0) : 0,
          })
    at += hh
    return el
  })
}

/**
 * The back of the tag: event name, a date and place line to fill in, and the
 * person's name again, because lanyard tags often turn around.
 */
export function info(
  cx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { align?: TextEl['align']; event: string; sub: string; name: string; eventFamily?: string; noEvent?: boolean; noName?: boolean },
): El[] {
  const { f } = cx
  const parts: { k: 'event' | 'sub' | 'gap' | 'name'; wt: number }[] = []
  if (!o.noEvent) parts.push({ k: 'event', wt: 1.7 })
  parts.push({ k: 'sub', wt: 0.75 })
  if (f.name && !o.noName) parts.push({ k: 'gap', wt: 0.45 }, { k: 'name', wt: 1.25 })
  const total = parts.reduce((a, p) => a + p.wt, 0)
  let at = y
  const out: El[] = []
  for (const p of parts) {
    const hh = (h * p.wt) / total
    if (p.k === 'event') out.push(text(s.tpl.part.event, s.tpl.event, x, at, w, hh, { color: o.event, weight: 800, align: o.align, family: o.eventFamily }))
    if (p.k === 'sub') out.push(text(s.tpl.part.eventSub, s.tpl.eventSub, x, at + hh * 0.1, w, hh * 0.8, { color: o.sub, weight: 500, align: o.align }))
    if (p.k === 'name') out.push(text(f.name!, tok(f.name), x, at, w, hh, { color: o.name, weight: 700, align: o.align }))
    at += hh
  }
  return out
}

export type Build = (cx: Ctx) => { background: string; elements: El[] }

export interface DesignTemplate {
  id: string
  /** kind of event, for the category filter (CATEGORIES in themeTemplates.ts) */
  cat: string
  /** extra search words, Korean and English; the name and category in the page language are searched too */
  tags: string[]
  /** front face */
  build: Build
  /** matching back face */
  back: Build
}

const FRONTS: Pick<DesignTemplate, 'id' | 'build'>[] = [
  {
    // coloured band across the top with the organisation in it
    id: 'band',
    build: (cx) => {
      const { W, H, b, c, f, u } = cx
      const bandH = H * (cx.land ? 0.3 : 0.24)
      const els: El[] = [rect(s.tpl.part.band, -b, -b, W + 2 * b, bandH + b, c.main)]
      if (f.org) els.push(text(f.org, tok(f.org), W * 0.08, bandH * 0.22, W * 0.84, bandH * 0.56, { color: c.onMain, weight: 700 }))
      els.push(...stack({ ...cx, f: { ...f, org: null } }, W * 0.08, bandH + u * 0.07, W * 0.84, H - bandH - u * 0.16, { name: INK, org: SUB, title: SUB }))
      return { background: PAPER, elements: els }
    },
  },
  {
    // thin stripe down the left edge, text set flush left
    id: 'stripe',
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const sw = Math.max(3, W * 0.055)
      const x = sw + u * 0.1
      return {
        background: PAPER,
        elements: [
          rect(s.tpl.part.band, -b, -b, sw + b, H + 2 * b, c.main),
          rect(s.tpl.part.line, x, H * 0.2, Math.min(12, W * 0.12), 0.9, c.accent),
          ...stack(cx, x, H * 0.24, W - x - u * 0.1, H * 0.6, { align: 'left', name: INK, org: c.mainText, title: SUB }),
        ],
      }
    },
  },
  {
    // the whole tag in the brand colour, a short accent rule under the name
    id: 'solid',
    build: (cx) => {
      const { W, H, c, f, u } = cx
      const els: El[] = []
      const nameH = H * 0.28
      const nameY = H * 0.36
      if (f.org) els.push(text(f.org, tok(f.org), W * 0.08, H * 0.14, W * 0.84, H * 0.13, { color: c.onMain, weight: 500, tracking: 40 }))
      if (f.name) els.push(text(f.name, tok(f.name), W * 0.06, nameY, W * 0.88, nameH, { color: c.onMain, weight: 800 }))
      els.push(rect(s.tpl.part.line, (W - Math.min(14, W * 0.14)) / 2, nameY + nameH + u * 0.03, Math.min(14, W * 0.14), 1, c.accent, { radius: 0.5 }))
      if (f.title) els.push(text(f.title, tok(f.title), W * 0.08, H * 0.74, W * 0.84, H * 0.12, { color: c.onMain, weight: 500 }))
      return { background: c.main, elements: els }
    },
  },
  {
    // pale brand background with a white card on it
    id: 'card',
    build: (cx) => {
      const { W, H, c, u } = cx
      const m = u * 0.07
      return {
        background: c.mainPale,
        elements: [
          rect(s.tpl.part.card, m, m, W - 2 * m, H - 2 * m, PAPER, { radius: Math.min(4, u * 0.06) }),
          circle(s.tpl.part.dot, W / 2, m + u * 0.1, Math.max(1.2, u * 0.025), c.main),
          ...stack(cx, m + u * 0.06, m + u * 0.18, W - 2 * m - u * 0.12, H - 2 * m - u * 0.26, { name: INK, org: c.mainText, title: SUB }),
        ],
      }
    },
  },
  {
    // fine double frame and a serif name, for formal events
    id: 'frame',
    build: (cx) => {
      const { W, H, c, u } = cx
      const m = u * 0.055
      const m2 = m + 1.2
      return {
        background: PAPER,
        elements: [
          rect(s.tpl.part.frame, m, m, W - 2 * m, H - 2 * m, null, { stroke: c.main, strokeWidth: 0.7 }),
          rect(s.tpl.part.frame, m2, m2, W - 2 * m2, H - 2 * m2, null, { stroke: c.main, strokeWidth: 0.25 }),
          ...stack(cx, m2 + u * 0.08, m2 + u * 0.1, W - 2 * m2 - u * 0.16, H - 2 * m2 - u * 0.2, {
            name: INK,
            org: c.mainText,
            title: SUB,
            nameFamily: serif(),
            nameWeight: 700,
            orgWeight: 500,
            orgTracking: 120,
          }),
        ],
      }
    },
  },
  {
    // round photo for each person
    id: 'photo',
    build: (cx) => {
      const { W, H, b, c, u } = cx
      if (cx.land) {
        const bandH = H * 0.12
        const d = Math.min(H * 0.6, W * 0.36)
        const px = W * 0.07
        const py = (H - bandH - d) / 2
        const tx = px + d + u * 0.09
        return {
          background: PAPER,
          elements: [
            circle(s.tpl.part.photoBg, px + d / 2, py + d / 2, d / 2 + 0.9, c.mainSoft),
            photo(px, py, d, d, true),
            ...stack(cx, tx, py, W - tx - u * 0.06, d, { align: 'left', name: INK, org: c.mainText, title: SUB }),
            rect(s.tpl.part.band, -b, H - bandH, W + 2 * b, bandH + b, c.main),
          ],
        }
      }
      // portrait: a plain band, the photo sitting on its lower edge, everything else under it
      const bandH = H * 0.2
      const d = Math.min(W * 0.52, H * 0.34)
      const py = bandH - d * 0.4
      const top = py + d + u * 0.07
      return {
        background: PAPER,
        elements: [
          rect(s.tpl.part.band, -b, -b, W + 2 * b, bandH + b, c.main),
          circle(s.tpl.part.photoBg, W / 2, py + d / 2, d / 2 + 1.2, PAPER),
          circle(s.tpl.part.photoBg, W / 2, py + d / 2, d / 2, c.mainSoft),
          photo((W - d) / 2, py, d, d, true),
          ...stack(cx, W * 0.08, top, W * 0.84, H - top - u * 0.12, { name: INK, org: c.mainText, title: SUB, orgFirst: false }),
          rect(s.tpl.part.line, (W - Math.min(12, W * 0.2)) / 2, H - u * 0.09, Math.min(12, W * 0.2), 1, c.accent, { radius: 0.5 }),
        ],
      }
    },
  },
  {
    // large and small circles bleeding off two corners
    id: 'circles',
    build: (cx) => {
      const { W, H, c, u } = cx
      const big = u * 0.55
      const top = cx.land ? H * 0.22 : H * 0.42
      return {
        background: PAPER,
        elements: [
          circle(s.tpl.part.dot, W - big * 0.1, big * 0.1, big, c.mainSoft),
          circle(s.tpl.part.dot, W + big * 0.12, -big * 0.18, big * 0.7, c.main),
          circle(s.tpl.part.dot, -u * 0.04, H + u * 0.04, u * 0.2, c.accent),
          ...stack(cx, W * 0.09, top, cx.land ? W * 0.6 : W * 0.82, H - top - u * 0.18, { align: 'left', name: INK, org: c.mainText, title: SUB }),
        ],
      }
    },
  },
  {
    // the tag split in two: brand block with the organisation, white side with the person
    id: 'split',
    build: (cx) => {
      const { W, H, b, c, f, u } = cx
      const els: El[] = []
      if (cx.land) {
        const bw = W * 0.36
        els.push(rect(s.tpl.part.band, -b, -b, bw + b, H + 2 * b, c.main))
        if (f.org) els.push(text(f.org, tok(f.org), u * 0.08, H * 0.2, bw - u * 0.16, H * 0.6, { color: c.onMain, weight: 700, lines: 3, size: Math.round(Math.min(16, bw * 0.55)) }))
        const tx = bw + u * 0.1
        els.push(...stack({ ...cx, f: { ...f, org: null } }, tx, H * 0.24, W - tx - u * 0.08, H * 0.52, { align: 'left', name: INK, org: SUB, title: SUB }))
      } else {
        const bh = H * 0.38
        els.push(rect(s.tpl.part.band, -b, -b, W + 2 * b, bh + b, c.main))
        if (f.org) els.push(text(f.org, tok(f.org), W * 0.1, bh * 0.2, W * 0.8, bh * 0.6, { color: c.onMain, weight: 700, lines: 2 }))
        els.push(...stack({ ...cx, f: { ...f, org: null } }, W * 0.08, bh + u * 0.1, W * 0.84, H - bh - u * 0.24, { name: INK, org: SUB, title: SUB }))
      }
      els.push(rect(s.tpl.part.line, -b, cx.land ? H - 1.6 : H - 1.6, W + 2 * b, 1.6 + b, c.accent))
      return { background: PAPER, elements: els }
    },
  },
  {
    // plain white, big name, one short rule
    id: 'minimal',
    build: (cx) => {
      const { W, H, c, f, u } = cx
      const x = W * 0.09
      const w = W * 0.82
      const els: El[] = [circle(s.tpl.part.dot, W - u * 0.12, u * 0.12, Math.max(1.2, u * 0.03), c.accent)]
      const nameY = H * 0.26
      const nameH = H * 0.3
      if (f.name) els.push(text(f.name, tok(f.name), x, nameY, w, nameH, { color: INK, weight: 700, align: 'left' }))
      els.push(rect(s.tpl.part.line, x, nameY + nameH + u * 0.04, Math.min(16, W * 0.16), 1.1, c.main))
      let y = nameY + nameH + u * 0.1
      for (const k of ['title', 'org'] as const) {
        if (!f[k]) continue
        els.push(text(f[k]!, tok(f[k]), x, y, w, H * 0.11, { color: k === 'org' ? c.mainText : SUB, weight: k === 'org' ? 600 : 500, align: 'left' }))
        y += H * 0.12
      }
      return { background: PAPER, elements: els }
    },
  },
  {
    // event pass: dark header with the event name, coloured footer with the role
    id: 'pass',
    build: (cx) => {
      const { W, H, b, c, f, u } = cx
      const headH = H * 0.2
      const footH = H * 0.2
      const els: El[] = [
        rect(s.tpl.part.band, -b, -b, W + 2 * b, headH + b, c.mainDeep),
        text(s.tpl.part.event, s.tpl.event, W * 0.08, headH * 0.2, W * 0.84, headH * 0.6, { color: c.onDeep, weight: 700, tracking: 60 }),
        rect(s.tpl.part.band, -b, H - footH, W + 2 * b, footH + b, c.accent),
      ]
      els.push(...stack({ ...cx, f: { ...f, title: null } }, W * 0.08, headH + u * 0.07, W * 0.84, H - headH - footH - u * 0.14, { name: INK, org: SUB, title: SUB, orgFirst: false }))
      if (f.title) els.push(text(f.title, tok(f.title), W * 0.08, H - footH * 0.8, W * 0.84, footH * 0.6, { color: c.onAccent, weight: 800, tracking: 80 }))
      return { background: PAPER, elements: els }
    },
  },
]

const BACKS: Record<string, Build> = {
  // band moves to the bottom and carries the name
  band: (cx) => {
    const { W, H, b, c, f, u } = cx
    const bandH = H * (cx.land ? 0.3 : 0.24)
    const els: El[] = [rect(s.tpl.part.band, -b, H - bandH, W + 2 * b, bandH + b, c.main)]
    els.push(...info({ ...cx, f: { ...f, name: null } }, W * 0.08, u * 0.12, W * 0.84, H - bandH - u * 0.2, { event: INK, sub: SUB, name: INK }))
    if (f.name) els.push(text(f.name, tok(f.name), W * 0.08, H - bandH * 0.8, W * 0.84, bandH * 0.6, { color: c.onMain, weight: 700 }))
    return { background: PAPER, elements: els }
  },
  // stripe on the other edge
  stripe: (cx) => {
    const { W, H, b, c, u } = cx
    const sw = Math.max(3, W * 0.055)
    const x = u * 0.12
    return {
      background: PAPER,
      elements: [
        rect(s.tpl.part.band, W - sw, -b, sw + b, H + 2 * b, c.main),
        rect(s.tpl.part.line, x, H * 0.2, Math.min(12, W * 0.12), 0.9, c.accent),
        ...info(cx, x, H * 0.25, W - sw - x - u * 0.1, H * 0.6, { align: 'left', event: INK, sub: SUB, name: c.mainText }),
      ],
    }
  },
  solid: (cx) => {
    const { W, H, c, u } = cx
    const rw = Math.min(14, W * 0.14)
    return {
      background: c.main,
      elements: [
        rect(s.tpl.part.line, (W - rw) / 2, H * 0.16, rw, 1, c.accent, { radius: 0.5 }),
        ...info(cx, W * 0.08, H * 0.16 + u * 0.08, W * 0.84, H * 0.68 - u * 0.08, { event: c.onMain, sub: c.onMain, name: c.onMain }),
      ],
    }
  },
  card: (cx) => {
    const { W, H, c, u } = cx
    const m = u * 0.07
    return {
      background: c.mainPale,
      elements: [
        rect(s.tpl.part.card, m, m, W - 2 * m, H - 2 * m, PAPER, { radius: Math.min(4, u * 0.06) }),
        circle(s.tpl.part.dot, W / 2, H - m - u * 0.1, Math.max(1.2, u * 0.025), c.main),
        ...info(cx, m + u * 0.06, m + u * 0.1, W - 2 * m - u * 0.12, H - 2 * m - u * 0.28, { event: INK, sub: SUB, name: c.mainText }),
      ],
    }
  },
  frame: (cx) => {
    const { W, H, c, u } = cx
    const m = u * 0.055
    const m2 = m + 1.2
    return {
      background: PAPER,
      elements: [
        rect(s.tpl.part.frame, m, m, W - 2 * m, H - 2 * m, null, { stroke: c.main, strokeWidth: 0.7 }),
        rect(s.tpl.part.frame, m2, m2, W - 2 * m2, H - 2 * m2, null, { stroke: c.main, strokeWidth: 0.25 }),
        ...info(cx, m2 + u * 0.08, m2 + u * 0.1, W - 2 * m2 - u * 0.16, H - 2 * m2 - u * 0.2, { event: INK, sub: SUB, name: c.mainText, eventFamily: serif() }),
      ],
    }
  },
  // same bands as the front, no photo
  photo: (cx) => {
    const { W, H, b, c, u } = cx
    if (cx.land) {
      const bandH = H * 0.12
      return {
        background: PAPER,
        elements: [
          rect(s.tpl.part.band, -b, H - bandH, W + 2 * b, bandH + b, c.main),
          ...info(cx, W * 0.08, u * 0.12, W * 0.84, H - bandH - u * 0.22, { event: INK, sub: SUB, name: c.mainText }),
        ],
      }
    }
    const bandH = H * 0.2
    const rw = Math.min(12, W * 0.2)
    return {
      background: PAPER,
      elements: [
        rect(s.tpl.part.band, -b, -b, W + 2 * b, bandH + b, c.main),
        ...info(cx, W * 0.08, bandH + u * 0.14, W * 0.84, H - bandH - u * 0.36, { event: INK, sub: SUB, name: c.mainText }),
        rect(s.tpl.part.line, (W - rw) / 2, H - u * 0.09, rw, 1, c.accent, { radius: 0.5 }),
      ],
    }
  },
  // circles on the opposite corners, text set flush right
  circles: (cx) => {
    const { W, H, c, u } = cx
    const big = u * 0.55
    const top = cx.land ? H * 0.24 : H * 0.42
    const w = cx.land ? W * 0.6 : W * 0.82
    return {
      background: PAPER,
      elements: [
        circle(s.tpl.part.dot, big * 0.1, big * 0.1, big, c.mainSoft),
        circle(s.tpl.part.dot, -big * 0.12, -big * 0.18, big * 0.7, c.main),
        circle(s.tpl.part.dot, W + u * 0.04, H + u * 0.04, u * 0.2, c.accent),
        ...info(cx, W * 0.91 - w, top, w, H - top - u * 0.2, { align: 'right', event: INK, sub: SUB, name: c.mainText }),
      ],
    }
  },
  // the block moves to the other side and holds the event name
  split: (cx) => {
    const { W, H, b, c, u } = cx
    const els: El[] = []
    if (cx.land) {
      const bw = W * 0.36
      els.push(rect(s.tpl.part.band, W - bw, -b, bw + b, H + 2 * b, c.main))
      els.push(text(s.tpl.part.event, s.tpl.event, W - bw + u * 0.08, H * 0.2, bw - u * 0.16, H * 0.6, { color: c.onMain, weight: 800, lines: 3, size: Math.round(Math.min(16, bw * 0.55)) }))
      els.push(...info(cx, u * 0.12, H * 0.28, W - bw - u * 0.22, H * 0.44, { align: 'left', event: INK, sub: SUB, name: INK, noEvent: true }))
    } else {
      const bh = H * 0.38
      els.push(rect(s.tpl.part.band, -b, H - bh, W + 2 * b, bh + b, c.main))
      els.push(text(s.tpl.part.event, s.tpl.event, W * 0.1, H - bh * 0.8, W * 0.8, bh * 0.6, { color: c.onMain, weight: 800, lines: 2 }))
      els.push(...info(cx, W * 0.08, u * 0.24, W * 0.84, H - bh - u * 0.36, { event: INK, sub: SUB, name: INK, noEvent: true }))
    }
    els.push(rect(s.tpl.part.line, -b, -b, W + 2 * b, 1.6 + b, c.accent))
    return { background: PAPER, elements: els }
  },
  minimal: (cx) => {
    const { W, H, c, f, u } = cx
    const x = W * 0.09
    const w = W * 0.82
    const els: El[] = [circle(s.tpl.part.dot, u * 0.12, u * 0.12, Math.max(1.2, u * 0.03), c.accent)]
    const evY = H * 0.24
    const evH = H * 0.24
    els.push(text(s.tpl.part.event, s.tpl.event, x, evY, w, evH, { color: INK, weight: 800, align: 'left' }))
    els.push(rect(s.tpl.part.line, x, evY + evH + u * 0.04, Math.min(16, W * 0.16), 1.1, c.main))
    els.push(text(s.tpl.part.eventSub, s.tpl.eventSub, x, evY + evH + u * 0.1, w, H * 0.11, { color: SUB, weight: 500, align: 'left' }))
    if (f.name) els.push(text(f.name, tok(f.name), x, H * 0.76, w, H * 0.12, { color: c.mainText, weight: 700, align: 'left' }))
    return { background: PAPER, elements: els }
  },
  // same header and footer; the body holds the date and place and the name
  pass: (cx) => {
    const { W, H, b, c, f, u } = cx
    const headH = H * 0.2
    const footH = H * 0.2
    const els: El[] = [
      rect(s.tpl.part.band, -b, -b, W + 2 * b, headH + b, c.mainDeep),
      text(s.tpl.part.event, s.tpl.event, W * 0.08, headH * 0.2, W * 0.84, headH * 0.6, { color: c.onDeep, weight: 700, tracking: 60 }),
      rect(s.tpl.part.band, -b, H - footH, W + 2 * b, footH + b, c.accent),
      ...info(cx, W * 0.08, headH + u * 0.08, W * 0.84, H - headH - footH - u * 0.16, { event: INK, sub: SUB, name: INK, noEvent: true }),
    ]
    if (f.title) els.push(text(f.title, tok(f.title), W * 0.08, H - footH * 0.8, W * 0.84, footH * 0.6, { color: c.onAccent, weight: 800, tracking: 80 }))
    return { background: PAPER, elements: els }
  },
}

const META: Record<string, Pick<DesignTemplate, 'cat' | 'tags'>> = {
  band: { cat: 'business', tags: ['띠', '회사', '기본', 'band', 'office'] },
  stripe: { cat: 'business', tags: ['선', '깔끔', 'line', 'clean'] },
  solid: { cat: 'basic', tags: ['단색', '강렬', 'bold', 'color'] },
  card: { cat: 'basic', tags: ['부드러운', '파스텔', 'soft', 'pastel'] },
  frame: { cat: 'formal', tags: ['격식', '고급', '테두리', '명조', 'elegant', 'border', 'serif'] },
  photo: { cat: 'basic', tags: ['사진', '얼굴', 'photo', 'picture', 'face'] },
  circles: { cat: 'basic', tags: ['원', '모던', 'circle', 'modern'] },
  split: { cat: 'business', tags: ['분할', '회사', 'split', 'company'] },
  minimal: { cat: 'business', tags: ['미니멀', '심플', '깔끔', 'simple', 'clean'] },
  pass: { cat: 'conference', tags: ['출입증', '행사', '컨퍼런스', '스태프', 'badge', 'conference', 'staff', 'event'] },
}

export const DESIGN_TEMPLATES: DesignTemplate[] = FRONTS.map((t) => ({ ...t, ...META[t.id], back: BACKS[t.id] }))

/** the first person of the practice list, for thumbnails when there is no list */
export function sampleRow(f: Fields): Record<string, string> {
  const [org, name, title] = s.data.sampleRows[1]
  const row: Record<string, string> = {}
  if (f.name) row[f.name] = name
  if (f.org) row[f.org] = org
  if (f.title) row[f.title] = title
  return row
}

export type Side = 'front' | 'back'

export function buildTemplate(t: DesignTemplate, o: { W: number; H: number; bleed: number; brand: Brand; fields: Fields; side?: Side }): Pick<Face, 'background' | 'elements'> {
  return (o.side === 'back' ? t.back : t.build)({ W: o.W, H: o.H, b: o.bleed, c: roles(o.brand), f: o.fields, u: Math.min(o.W, o.H), land: o.W >= o.H * 1.05 })
}

// ---- changing the colours of a finished design ----------------------------------

function colorsOf(faces: Face[]): Map<string, number> {
  const seen = new Map<string, number>()
  const add = (c: string | null | undefined) => {
    if (!c || !/^#[0-9a-f]{3,6}$/i.test(c)) return
    const h = normHex(c)
    seen.set(h, (seen.get(h) ?? 0) + 1)
  }
  for (const f of faces) {
    add(f.background)
    for (const e of f.elements) {
      if (e.type === 'shape') {
        add(e.fill)
        add(e.stroke)
      } else if (e.type === 'text') add(e.color)
      else if (e.type === 'qr') {
        add(e.color)
        add(e.background)
      }
    }
  }
  return seen
}

/**
 * The brand colours a design was made with, found from the colours it uses:
 * the colour whose shades explain the most of the design is the main one.
 * Works on any design, also one changed by hand or loaded from a file.
 */
export function detectBrand(faces: Face[]): { main: string; accent: string | null } | null {
  const used = colorsOf(faces)
  const candidates = [...used.keys()].filter(isChromatic)
  const score = (set: string[]) => set.reduce((a, c) => a + (used.has(c) ? 1 + Math.min(used.get(c)!, 4) * 0.1 : 0), 0)
  let main: string | null = null
  let best = 0
  for (const m of candidates) {
    const r = roles({ main: m, accent: m })
    const sc = score([...new Set(MAIN_ROLES.map((k) => r[k]))]) + (used.get(m) ?? 0) * 0.01
    if (sc > best) [best, main] = [sc, m]
  }
  if (!main) return null
  const r = roles({ main, accent: main })
  const explained = new Set(MAIN_ROLES.map((k) => r[k]))
  let accent: string | null = null
  best = 0
  for (const a of candidates) {
    if (explained.has(a)) continue
    const ra = roles({ main, accent: a })
    const sc = score([...new Set(ACCENT_ROLES.map((k) => ra[k]))]) + (used.get(a) ?? 0) * 0.01
    if (sc > best) [best, accent] = [sc, a]
  }
  return { main, accent }
}

/** the colour right under an element's centre: the topmost filled shape beneath it, or the face background */
function colorUnder(face: Face, index: number): string {
  const el = face.elements[index]
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  for (let i = index - 1; i >= 0; i--) {
    const e = face.elements[i]
    if (e.type !== 'shape' || !e.fill || e.hidden || e.opacity < 0.5) continue
    const inside =
      e.shape === 'ellipse'
        ? ((cx - e.x - e.w / 2) / (e.w / 2)) ** 2 + ((cy - e.y - e.h / 2) / (e.h / 2)) ** 2 <= 1
        : cx >= e.x && cx <= e.x + e.w && cy >= e.y && cy <= e.y + e.h
    if (inside) return normHex(e.fill)
  }
  return normHex(face.background)
}

/**
 * Swap one brand's colours for another's across the faces (changed in place).
 * Every shade (deep, soft, pale) moves with its colour, and white or dark
 * letters standing on a recoloured area switch so they stay readable.
 * Returns how many colours changed.
 */
export function recolorFaces(faces: Face[], from: { main: string; accent: string | null }, to: Brand): number {
  const rf = roles({ main: from.main, accent: from.accent ?? from.main })
  const rt = roles(to)
  // when two jobs share one colour (a dark brand colour is also its own letter colour),
  // shapes take the colour itself and letters take the readable version
  const makeMap = (order: readonly (keyof Roles)[]) => {
    const m = new Map<string, string>()
    for (const k of order) if (!m.has(rf[k])) m.set(rf[k], rt[k])
    if (from.accent) for (const k of ACCENT_ROLES) if (!m.has(rf[k])) m.set(rf[k], rt[k])
    for (const [k, v] of m) if (k === v) m.delete(k)
    return m
  }
  const map = makeMap(MAIN_ROLES)
  const textMap = makeMap(['mainText', ...MAIN_ROLES])
  if (!map.size && !textMap.size) return 0
  const swapWith = (m: Map<string, string>) => (c: string | null): string | null => (c && /^#[0-9a-f]{3,6}$/i.test(c) ? (m.get(normHex(c)) ?? c) : c)
  const swap = swapWith(map)
  const swapText = swapWith(textMap)
  let changed = 0
  for (const face of faces) {
    const before: Face = { ...face, elements: face.elements.map((e) => ({ ...e })) as El[] }
    const nb = swap(face.background)!
    if (nb !== face.background) {
      face.background = nb
      changed++
    }
    for (const e of face.elements) {
      if (e.type === 'shape') {
        const [f, st] = [swap(e.fill), swap(e.stroke)]
        if (f !== e.fill || st !== e.stroke) changed++
        e.fill = f
        e.stroke = st
      } else if (e.type === 'qr') {
        const c = swap(e.color)!
        if (c !== e.color) {
          e.color = c
          changed++
        }
      } else if (e.type === 'text') {
        const c = swapText(e.color)!
        if (c !== e.color) {
          e.color = c
          changed++
        }
      }
    }
    // letters in plain white or ink follow the colour under them
    face.elements.forEach((e, i) => {
      if (e.type !== 'text') return
      const old = normHex(e.color)
      if (old !== PAPER && old !== INK) return
      const under0 = colorUnder(before, i)
      const under1 = colorUnder(face, i)
      if (under0 === under1 || old !== onColor(under0)) return
      const next = onColor(under1)
      if (next !== old) {
        e.color = next
        changed++
      }
    })
  }
  return changed
}
