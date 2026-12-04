// Ready-made designs. Each one is drawn from two brand colours, so a team can
// pick its own colours and every template follows. Sizes are worked out from the
// tag size, so the same template fits landscape, portrait and card tags.
import { lang, s } from '../i18n'
import { defaultFamily } from '../lib/fonts'
import { uid } from './defaults'
import type { El, Face, PhotoEl, QrEl, ShapeEl, TextEl } from './types'
import type { Fields } from './fieldMatch'

export type { Fields }

export interface Brand {
  main: string
  accent: string
}

// deep navy with a soft gold: calm, easy on the eye, at home at official events
export const DEFAULT_BRAND: Brand = { main: '#1f3a5f', accent: '#c9a063' }

/** colour pairs offered beside the brand colours, one click each; the first is the default */
export const PALETTES: Brand[] = [
  DEFAULT_BRAND,
  { main: '#1e2f4f', accent: '#e07a5f' }, // navy, coral
  { main: '#2f5d50', accent: '#d4a373' }, // forest, sand
  { main: '#44546a', accent: '#7fb3d5' }, // slate, sky
  { main: '#6d2e46', accent: '#d89a8a' }, // burgundy, rose
  { main: '#1d5c8c', accent: '#5fb9a8' }, // ocean, mint
  { main: '#6b8068', accent: '#c8714d' }, // sage, terracotta
  { main: '#4b3b6b', accent: '#c3a6e0' }, // plum, lilac
  { main: '#2d3036', accent: '#f2c230' }, // charcoal, yellow
  { main: '#2453b3', accent: '#ffc83d' }, // royal blue, sunshine (sports days)
  { main: '#f08a24', accent: '#3fa7d6' }, // tangerine, sky (kids)
  { main: '#15803d', accent: '#7f1d1d' }, // green, maroon
]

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

/** a QR code; its text may hold {column} tokens, filled per person */
export function qr(name: string, content: string, x: number, y: number, size: number, color: string): QrEl {
  return { ...elBase(name, x, y, size, size), type: 'qr', text: content, color, background: null }
}

export function photo(x: number, y: number, w: number, h: number, round: boolean): PhotoEl {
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
]

const BACKS: Record<string, Build> = {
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
}

const META: Record<string, Pick<DesignTemplate, 'cat' | 'tags'>> = {
  photo: { cat: 'basic', tags: ['사진', '얼굴', 'photo', 'picture', 'face'] },
  circles: { cat: 'basic', tags: ['원', '모던', 'circle', 'modern'] },
}

export const DESIGN_TEMPLATES: DesignTemplate[] = FRONTS.map((t) => ({ ...t, ...META[t.id], back: BACKS[t.id] }))

/** the first person of the practice list, for thumbnails when there is no list */
export function sampleRow(f: Fields): Record<string, string> {
  const [org, name, title, , email] = s.data.sampleRows[1]
  const row: Record<string, string> = {}
  if (f.name) row[f.name] = name
  if (f.org) row[f.org] = org
  if (f.title) row[f.title] = title
  if (f.email && email) row[f.email] = email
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
