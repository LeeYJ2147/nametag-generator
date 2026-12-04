// Themed designs for kinds of events (school, sports, music, outdoors …).
// Pictures are built from plain rectangles, circles and turned squares, so they
// print sharp, stay editable as layers, and take the brand colours like the rest.
import { s } from '../i18n'
import type { El, ShapeEl } from './types'
import {
  DESIGN_TEMPLATES,
  INK,
  PAPER,
  SUB,
  circle,
  info,
  mix,
  onColor,
  rect,
  serif,
  stack,
  text,
  type Ctx,
  type DesignTemplate,
  type Side,
} from './designTemplates'
import { CLEAN_TEMPLATES } from './cleanTemplates'

/** kinds of events, in the order the filter shows them; labels live in s.tpl.cats */
export const CATEGORIES = ['basic', 'business', 'conference', 'school', 'kids', 'sports', 'outdoor', 'music', 'party', 'formal', 'club', 'season'] as const

// fixed colours for things that have their own colour whatever the brand
const WOOD = '#d9a66b'
const TRUNK = '#8a6343'
const GREY = '#d1d5db'
const DISC = '#1f2328'

// ---- shape helpers ---------------------------------------------------------------

const P = () => s.tpl.part
/** a square turned 45°, centred on (cx, cy); `size` is its side */
const diamond = (cx: number, cy: number, size: number, fill: string): ShapeEl => ({ ...rect(P().dot, cx - size / 2, cy - size / 2, size, size, fill), rotation: 45 })
/** a bar from one point to another */
function bar(x1: number, y1: number, x2: number, y2: number, thick: number, fill: string, round = true): ShapeEl {
  const len = Math.hypot(x2 - x1, y2 - y1)
  const el = rect(P().line, (x1 + x2) / 2 - len / 2, (y1 + y2) / 2 - thick / 2, len, thick, fill, { radius: round ? thick / 2 : 0 })
  return { ...el, rotation: Math.round((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI) }
}
const ellipse = (cx: number, cy: number, w: number, h: number, fill: string, rotation = 0): ShapeEl => ({ ...rect(P().dot, cx - w / 2, cy - h / 2, w, h, fill, { shape: 'ellipse' }), rotation })
const ring = (cx: number, cy: number, r: number, stroke: string, width: number): ShapeEl => rect(P().dot, cx - r, cy - r, 2 * r, 2 * r, null, { shape: 'ellipse', stroke, strokeWidth: width })
const faded = <T extends El>(el: T, opacity: number): T => ({ ...el, opacity })

/** the same scatter every time for one design, so thumbnails don't jump */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function heart(cx: number, cy: number, size: number, fill: string): El[] {
  const a = size * 0.62
  const o = a / (2 * Math.SQRT2)
  return [diamond(cx, cy, a, fill), circle(P().dot, cx - o, cy - o, a / 2, fill), circle(P().dot, cx + o, cy - o, a / 2, fill)]
}
function flower(cx: number, cy: number, r: number, petal: string, middle: string): El[] {
  const out: El[] = []
  for (let i = 0; i < 5; i++) {
    const a = (i * 72 - 90) * (Math.PI / 180)
    out.push(ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.95, r * 0.6, petal, i * 72 - 90))
  }
  out.push(circle(P().dot, cx, cy, r * 0.3, middle))
  return out
}
function snowflake(cx: number, cy: number, r: number, color: string): El[] {
  const t = Math.max(0.35, r * 0.12)
  return [0, 60, 120].map((deg) => {
    const a = (deg * Math.PI) / 180
    return bar(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, t, color)
  })
}
function tree(x: number, ground: number, r: number, crown: string): El[] {
  return [rect(P().dot, x - r * 0.16, ground - r * 1.3, r * 0.32, r * 1.3 + 0.5, TRUNK), circle(P().dot, x, ground - r * 1.55, r, crown)]
}
function note(x: number, y: number, size: number, color: string, flag = false): El[] {
  const els: El[] = [ellipse(x, y, size * 1.35, size, color, -20), rect(P().line, x + size * 0.52, y - size * 3, Math.max(0.4, size * 0.16), size * 3, color)]
  if (flag) els.push(bar(x + size * 0.6, y - size * 3, x + size * 1.3, y - size * 2.2, Math.max(0.4, size * 0.2), color))
  return els
}

// ---- how a themed design is put together -----------------------------------------

interface Box {
  x: number
  y: number
  w: number
  h: number
}
interface Deco {
  background: string
  /** pictures under the text */
  under: El[]
  /** pictures over the text (rare) */
  over?: El[]
  /** where the text goes */
  safe: Box
  align?: 'left' | 'center' | 'right'
  /** colours of the letters */
  ink: string
  sub: string
  /** the organisation on the front, the name on the back */
  lead: string
  /** the event name on the front goes in its own box (a header band …) instead of above the name */
  eventBox?: Box & { color: string }
  /** leave the event name off the front */
  noEvent?: boolean
  nameFamily?: string
}

/** the back shows the picture mirrored left to right, so a pair reads as one design */
function mirror(d: Deco, W: number): Deco {
  const flip = <T extends El>(e: T): T => ({ ...e, x: W - e.x - e.w, rotation: -e.rotation })
  const box = <B extends Box>(b: B): B => ({ ...b, x: W - b.x - b.w })
  return {
    ...d,
    under: d.under.map(flip),
    over: d.over?.map(flip),
    safe: box(d.safe),
    eventBox: d.eventBox && box(d.eventBox),
    align: d.align === 'left' ? 'right' : d.align === 'right' ? 'left' : d.align,
  }
}

function compose(cx: Ctx, d: Deco, side: Side) {
  const { x, y, w, h } = d.safe
  const align = d.align ?? 'center'
  const els: El[] = [...d.under]
  if (side === 'front') {
    let top = y
    let room = h
    if (d.eventBox) {
      const e = d.eventBox
      els.push(text(P().event, s.tpl.event, e.x, e.y, e.w, e.h, { color: e.color, weight: 700, align }))
    } else if (!d.noEvent) {
      els.push(text(P().event, s.tpl.event, x, y, w, h * 0.17, { color: d.lead, weight: 700, align }))
      top = y + h * 0.22
      room = h * 0.78
    }
    els.push(...stack(cx, x, top, w, room, { align, name: d.ink, org: d.lead, title: d.sub, nameFamily: d.nameFamily }))
  } else {
    els.push(...info(cx, x, y, w, h, { align, event: d.ink, sub: d.sub, name: d.lead, eventFamily: d.nameFamily }))
  }
  els.push(...(d.over ?? []))
  return { background: d.background, elements: els }
}

function themed(id: string, cat: string, tags: string[], deco: (cx: Ctx) => Deco, flipBack = true): DesignTemplate {
  return {
    id,
    cat,
    tags,
    build: (cx) => compose(cx, deco(cx), 'front'),
    back: (cx) => compose(cx, flipBack ? mirror(deco(cx), cx.W) : deco(cx), 'back'),
  }
}

/** standard letter colours on white */
const onWhite = (cx: Ctx) => ({ ink: INK, sub: SUB, lead: cx.c.mainText })
/** standard letter colours on a dark background */
const onDark = (bg: string) => ({ ink: onColor(bg), sub: onColor(bg), lead: onColor(bg) })

// ---- the themes ------------------------------------------------------------------

export const THEME_TEMPLATES: DesignTemplate[] = [
  // ===== conference
  themed('lecture', 'conference', ['강연', '세미나', '포럼', '발표', 'lecture', 'seminar', 'forum', 'talk'], (cx) => {
    const { W, H, b, c, u } = cx
    const hh = H * 0.18
    const dots: El[] = []
    const step = u * 0.07
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) dots.push(circle(P().dot, W - u * 0.08 - i * step, H - u * 0.08 - j * step, u * 0.016, c.mainSoft))
    return {
      background: PAPER,
      under: [rect(P().band, -b, -b, W + 2 * b, hh + b, c.mainDeep), rect(P().line, W * 0.08, hh + u * 0.06, Math.min(14, W * 0.15), 1, c.accent), ...dots],
      safe: { x: W * 0.08, y: hh + u * 0.12, w: W * 0.84, h: H - hh - u * 0.26 },
      align: 'left',
      eventBox: { x: W * 0.08, y: hh * 0.22, w: W * 0.84, h: hh * 0.56, color: c.onDeep },
      ...onWhite(cx),
    }
  }),
  themed('academic', 'conference', ['학술대회', '학회', '논문', '대학', 'academic', 'symposium', 'university'], (cx) => {
    const { W, H, b, c, u } = cx
    const rw = Math.max(5, u * 0.12)
    const rx = W * 0.08
    const rh = H * 0.42
    const x = rx + rw + u * 0.08
    return {
      background: PAPER,
      under: [
        rect(P().band, rx, -b, rw, rh + b, c.main),
        diamond(rx + rw / 2, rh, rw * 0.72, PAPER),
        rect(P().line, -b, H - u * 0.05, W + 2 * b, u * 0.05 + b, c.mainSoft),
      ],
      safe: { x, y: u * 0.1, w: W - x - u * 0.08, h: H - u * 0.24 },
      align: 'left',
      nameFamily: serif(),
      ...onWhite(cx),
    }
  }),
  themed('network', 'conference', ['네트워킹', '연결', '스타트업', 'IT', 'network', 'startup', 'tech', 'meetup'], (cx) => {
    const { W, H, c, u, land } = cx
    const ox = land ? W * 0.72 : W * 0.5
    const oy = land ? H * 0.3 : H * 0.17
    const r = u * 0.22
    const pts = [
      [ox, oy],
      [ox + r * 0.9, oy - r * 0.45],
      [ox + r * 0.7, oy + r * 0.85],
      [ox - r * 0.85, oy + r * 0.55],
      [ox - r * 0.5, oy - r * 0.8],
    ]
    const cols = [c.main, c.accent, c.mainSoft, c.main, c.accent]
    const lines = [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 2],
      [3, 4],
    ].map(([a, z]) => bar(pts[a][0], pts[a][1], pts[z][0], pts[z][1], 0.5, c.mainSoft))
    const nodes = pts.map(([x, y], i) => circle(P().dot, x, y, u * (i === 0 ? 0.055 : 0.035), cols[i]))
    return {
      background: PAPER,
      under: [...lines, ...nodes],
      safe: land ? { x: W * 0.07, y: H * 0.16, w: W * 0.56, h: H * 0.7 } : { x: W * 0.08, y: H * 0.36, w: W * 0.84, h: H * 0.56 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),

  // ===== business
  themed('corner', 'business', ['모서리', '브래킷', '모던', 'corner', 'bracket', 'modern'], (cx) => {
    const { W, H, c, u } = cx
    const m = u * 0.07
    const L = u * 0.22
    const t = 1.2
    return {
      background: PAPER,
      under: [
        rect(P().line, m, m, L, t, c.main),
        rect(P().line, m, m, t, L, c.main),
        rect(P().line, W - m - L, H - m - t, L, t, c.main),
        rect(P().line, W - m - t, H - m - L, t, L, c.main),
        circle(P().dot, W - m - 1, m + 1, 1, c.accent),
      ],
      safe: { x: m + u * 0.08, y: m + u * 0.08, w: W - 2 * m - u * 0.16, h: H - 2 * m - u * 0.16 },
      noEvent: true,
      ...onWhite(cx),
    }
  }),
  themed('diagonal', 'business', ['사선', '역동', '스포티', 'diagonal', 'dynamic'], (cx) => {
    const { W, H, c, u, land } = cx
    const len = Math.hypot(W, H)
    const a = (cx2: number, cy2: number, h: number, fill: string): ShapeEl => ({ ...rect(P().band, cx2 - len / 2, cy2 - h / 2, len, h, fill), rotation: -32 })
    return {
      background: PAPER,
      under: [a(W, 0, u * 0.42, c.main), a(W - u * 0.02, u * 0.27, u * 0.05, c.accent)],
      safe: land ? { x: W * 0.07, y: H * 0.3, w: W * 0.62, h: H * 0.6 } : { x: W * 0.08, y: H * 0.5, w: W * 0.84, h: H * 0.44 },
      align: 'left',
      ...onWhite(cx),
    }
  }),
  themed('tab', 'business', ['폴더', '탭', '문서', '사무', 'folder', 'tab', 'office'], (cx) => {
    const { W, H, c, u } = cx
    const m = u * 0.06
    const tabH = u * 0.17
    const top = m + tabH * 0.8
    return {
      background: c.mainPale,
      under: [
        rect(P().card, m, m, W * 0.42, tabH + 2, PAPER, { radius: 2 }),
        rect(P().card, m, top, W - 2 * m, H - top - m, PAPER, { radius: 2.5 }),
        rect(P().line, m + u * 0.05, m + tabH * 0.38, u * 0.05, u * 0.05, c.main, { radius: 0.6 }),
      ],
      safe: { x: m + u * 0.08, y: top + u * 0.06, w: W - 2 * m - u * 0.16, h: H - top - m - u * 0.12 },
      align: 'left',
      eventBox: { x: m + u * 0.13, y: m + tabH * 0.15, w: W * 0.42 - u * 0.16, h: tabH * 0.7, color: c.mainText },
      ...onWhite(cx),
    }
  }),

  // ===== school
  themed('pencil', 'school', ['연필', '학교', '공부', '학생', 'pencil', 'school', 'study', 'student'], (cx) => {
    const { W, H, c, u } = cx
    const ph = Math.max(4, u * 0.1)
    const y = H - u * 0.16 - ph
    const x0 = W * 0.08
    const x1 = W * 0.8
    return {
      background: PAPER,
      under: [
        diamond(x1, y + ph / 2, ph * 1.05, WOOD),
        diamond(x1 + ph * 0.5, y + ph / 2, ph * 0.32, INK),
        rect(P().band, x0 + ph * 0.9, y, x1 - x0 - ph * 0.9, ph, c.accent),
        rect(P().line, x0 + ph * 0.9, y + ph * 0.35, x1 - x0 - ph * 0.9, ph * 0.3, c.accentSoft),
        rect(P().band, x0 + ph * 0.55, y, ph * 0.4, ph, GREY),
        rect(P().band, x0, y, ph * 0.6, ph, c.main, { radius: ph * 0.25 }),
      ],
      safe: { x: W * 0.08, y: u * 0.1, w: W * 0.84, h: y - u * 0.16 },
      ...onWhite(cx),
    }
  }),
  themed('notebook', 'school', ['공책', '노트', '학교', '줄', 'notebook', 'note', 'school', 'lined'], (cx) => {
    const { W, H, b, c, u } = cx
    const lines: El[] = []
    for (let y = u * 0.2; y < H - u * 0.05; y += u * 0.1) lines.push(rect(P().line, -b, y, W + 2 * b, 0.3, c.mainSoft))
    const mx = W * 0.15
    const holes: El[] = []
    for (let i = 1; i <= 3; i++) holes.push(circle(P().dot, W * 0.065, (H * i) / 4, u * 0.022, GREY))
    return {
      background: PAPER,
      under: [...lines, rect(P().line, mx, -b, 0.5, H + 2 * b, c.accent), ...holes],
      safe: { x: mx + u * 0.08, y: u * 0.1, w: W - mx - u * 0.16, h: H - u * 0.2 },
      align: 'left',
      ...onWhite(cx),
    }
  }),
  themed('gradcap', 'school', ['졸업', '입학', '학사모', '신입생', 'graduation', 'freshman', 'cap'], (cx) => {
    const { W, H, c, u, land } = cx
    const s0 = u * (land ? 0.26 : 0.3)
    const gx = land ? W * 0.16 : W / 2
    const gy = land ? H * 0.48 : H * 0.18
    const cap: El[] = [
      rect(P().dot, gx - s0 * 0.36, gy, s0 * 0.72, s0 * 0.42, c.mainDeep, { radius: s0 * 0.12 }),
      diamond(gx, gy, s0 * 0.72, c.main),
      circle(P().dot, gx, gy, s0 * 0.05, c.accent),
      bar(gx, gy, gx + s0 * 0.48, gy + s0 * 0.08, 0.5, c.accent),
      bar(gx + s0 * 0.48, gy + s0 * 0.08, gx + s0 * 0.48, gy + s0 * 0.42, 0.5, c.accent),
      ellipse(gx + s0 * 0.48, gy + s0 * 0.47, s0 * 0.1, s0 * 0.16, c.accent),
    ]
    return {
      background: c.mainPale,
      under: cap,
      safe: land ? { x: W * 0.36, y: H * 0.14, w: W * 0.58, h: H * 0.72 } : { x: W * 0.08, y: H * 0.34, w: W * 0.84, h: H * 0.58 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),
  themed('chalkboard', 'school', ['칠판', '교실', '선생님', '학교', 'chalkboard', 'classroom', 'teacher'], (cx) => {
    const { W, H, c, u } = cx
    const m = u * 0.055
    const trayH = u * 0.05
    return {
      background: WOOD,
      under: [
        rect(P().card, m, m, W - 2 * m, H - 2 * m - trayH, c.mainDeep, { radius: 1 }),
        rect(P().band, m, H - m - trayH, W - 2 * m, trayH, mix(WOOD, '#000000', 0.2)),
        rect(P().dot, W * 0.62, H - m - trayH - 1.2, u * 0.12, 1.2, PAPER, { radius: 0.5 }),
        rect(P().dot, W * 0.62 + u * 0.15, H - m - trayH - 1.2, u * 0.08, 1.2, c.accent, { radius: 0.5 }),
      ],
      safe: { x: m + u * 0.08, y: m + u * 0.08, w: W - 2 * m - u * 0.16, h: H - 2 * m - trayH - u * 0.18 },
      ...onDark(c.mainDeep),
    }
  }, false),

  // ===== kids
  themed('balloons', 'kids', ['풍선', '어린이', '생일', '축하', 'balloon', 'kids', 'birthday'], (cx) => {
    const { W, H, c, u, land } = cx
    const bw = u * 0.15
    const bx = land ? W * 0.8 : W * 0.72
    const by = land ? H * 0.32 : H * 0.15
    const items: [number, number, string][] = [
      [bx - bw * 0.9, by + bw * 0.25, c.mainSoft],
      [bx + bw * 0.85, by + bw * 0.1, c.accent],
      [bx, by - bw * 0.15, c.main],
    ]
    const els: El[] = []
    for (const [x, y, col] of items) {
      els.push(bar(x, y + bw * 0.6, bx, by + bw * 2.6, 0.3, SUB))
      els.push(ellipse(x, y, bw, bw * 1.22, col))
      els.push(diamond(x, y + bw * 0.62, bw * 0.16, col))
    }
    return {
      background: c.mainPale,
      under: els,
      safe: land ? { x: W * 0.07, y: H * 0.16, w: W * 0.58, h: H * 0.7 } : { x: W * 0.08, y: H * 0.42, w: W * 0.84, h: H * 0.5 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),
  themed('rainbow', 'kids', ['무지개', '어린이', '유치원', '꿈', 'rainbow', 'kids', 'kindergarten'], (cx) => {
    const { W, H, c, u } = cx
    const R = u * 0.4
    const k = R * 0.17
    const ox = W / 2
    const oy = H + u * 0.04
    return {
      background: PAPER,
      under: [
        circle(P().dot, ox, oy, R, c.main),
        circle(P().dot, ox, oy, R - k, c.accent),
        circle(P().dot, ox, oy, R - 2 * k, c.mainSoft),
        circle(P().dot, ox, oy, R - 3 * k, PAPER),
        circle(P().dot, ox - R * 1.05, H - u * 0.04, u * 0.06, c.mainPale),
        circle(P().dot, ox + R * 1.05, H - u * 0.04, u * 0.06, c.mainPale),
      ],
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: H - R - u * 0.12 },
      ...onWhite(cx),
    }
  }, false),
  themed('crayon', 'kids', ['크레파스', '색연필', '미술', '어린이', 'crayon', 'art', 'kids'], (cx) => {
    const { W, H, b, c, u } = cx
    const cols = [c.main, c.accent, c.mainSoft, c.mainDeep, c.accentSoft, c.main]
    const cw = Math.min(u * 0.08, (W * 0.84) / cols.length / 1.4)
    const gap = cw * 0.4
    const total = cols.length * cw + (cols.length - 1) * gap
    const x0 = (W - total) / 2
    const els: El[] = []
    cols.forEach((col, i) => {
      const hh = u * (0.16 + ((i * 37) % 5) * 0.02)
      const x = x0 + i * (cw + gap)
      els.push(diamond(x + cw / 2, H - hh, cw * 0.7, col))
      els.push(rect(P().dot, x, H - hh, cw, hh + b, col))
      els.push(rect(P().line, x, H - hh + cw * 0.5, cw, 0.5, PAPER))
    })
    return {
      background: PAPER,
      under: els,
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: H - u * 0.34 },
      ...onWhite(cx),
    }
  }, false),
  themed('blocks', 'kids', ['블록', '장난감', '쌓기', '어린이', 'blocks', 'toy', 'kids'], (cx) => {
    const { W, H, c, u, land } = cx
    const s1 = u * 0.2
    const x = W - u * 0.1
    const y = H - u * 0.06
    return {
      background: PAPER,
      under: [
        rect(P().dot, x - s1, y - s1, s1, s1, c.main, { radius: 1.2 }),
        { ...rect(P().dot, x - s1 * 1.95, y - s1 * 0.8, s1 * 0.8, s1 * 0.8, c.accent, { radius: 1 }), rotation: -8 },
        { ...rect(P().dot, x - s1 * 0.8, y - s1 * 1.75, s1 * 0.65, s1 * 0.65, c.mainSoft, { radius: 1 }), rotation: 12 },
      ],
      safe: land ? { x: W * 0.07, y: H * 0.14, w: W * 0.62, h: H * 0.72 } : { x: W * 0.08, y: H * 0.1, w: W * 0.84, h: H * 0.56 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),
  themed('sunny', 'kids', ['해', '햇님', '여름', '구름', '어린이', 'sun', 'sunny', 'summer', 'cloud'], (cx) => {
    const { W, H, c, u } = cx
    const r = u * 0.11
    const sx = u * 0.15
    const sy = u * 0.15
    const rays: El[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 * Math.PI) / 180
      rays.push(bar(sx + Math.cos(a) * r * 1.4, sy + Math.sin(a) * r * 1.4, sx + Math.cos(a) * r * 1.9, sy + Math.sin(a) * r * 1.9, Math.max(0.6, r * 0.18), c.accent))
    }
    const cxl = W - u * 0.2
    const cyl = H - u * 0.1
    return {
      background: PAPER,
      under: [
        ...rays,
        circle(P().dot, sx, sy, r, c.accent),
        circle(P().dot, cxl - u * 0.08, cyl, u * 0.06, c.mainSoft),
        circle(P().dot, cxl, cyl - u * 0.04, u * 0.08, c.mainSoft),
        circle(P().dot, cxl + u * 0.09, cyl, u * 0.055, c.mainSoft),
      ],
      safe: { x: W * 0.12, y: u * 0.3, w: W * 0.76, h: H - u * 0.48 },
      ...onWhite(cx),
    }
  }),

  // ===== sports
  themed('track', 'sports', ['트랙', '육상', '달리기', '체육대회', '운동회', 'track', 'running', 'sports day'], (cx) => {
    const { W, H, b, c, u } = cx
    const th = H * 0.26
    const y = H - th
    const lanes: El[] = []
    for (let i = 1; i < 4; i++) lanes.push(rect(P().line, -b, y + (th * i) / 4, W + 2 * b, 0.45, PAPER))
    return {
      background: PAPER,
      under: [rect(P().band, -b, y, W + 2 * b, th + b, c.main), ...lanes, rect(P().line, W * 0.78, y, 1.2, th + b, PAPER), rect(P().line, -b, y - 1.2, W + 2 * b, 1.2, c.accent)],
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: y - u * 0.14 },
      ...onWhite(cx),
    }
  }),
  themed('ball', 'sports', ['공', '농구', '구기', '스포츠', '동호회', 'ball', 'basketball', 'sports'], (cx) => {
    const { W, H, c, u, land } = cx
    const r = u * 0.42
    const bx = W - r * 0.35
    const by = H - r * 0.35
    const seam = mix(c.accent, '#000000', 0.45)
    return {
      background: PAPER,
      under: [
        circle(P().dot, bx, by, r, c.accent),
        bar(bx - r, by, bx + r, by, 0.6, seam, false),
        bar(bx, by - r, bx, by + r, 0.6, seam, false),
        ring(bx, by, r * 0.62, seam, 0.5),
      ],
      safe: land ? { x: W * 0.07, y: H * 0.12, w: W * 0.58, h: H * 0.72 } : { x: W * 0.08, y: H * 0.08, w: W * 0.84, h: H * 0.5 },
      align: 'left',
      ...onWhite(cx),
    }
  }),
  themed('jersey', 'sports', ['유니폼', '줄무늬', '팀', '체육대회', 'jersey', 'stripes', 'team'], (cx) => {
    const { W, H, b, c, u } = cx
    const s1 = Math.max(3, W * 0.05)
    const s2 = Math.max(1, W * 0.015)
    const g = s2
    return {
      background: PAPER,
      under: [
        rect(P().band, -b, -b, s1 + b, H + 2 * b, c.main),
        rect(P().band, s1 + g, -b, s2, H + 2 * b, c.accent),
        rect(P().band, W - s1, -b, s1 + b, H + 2 * b, c.main),
        rect(P().band, W - s1 - g - s2, -b, s2, H + 2 * b, c.accent),
      ],
      safe: { x: s1 + g + s2 + u * 0.08, y: u * 0.1, w: W - 2 * (s1 + g + s2 + u * 0.08), h: H - u * 0.2 },
      ...onWhite(cx),
    }
  }, false),
  themed('medal', 'sports', ['메달', '시상', '우승', '대회', 'medal', 'award', 'winner', 'tournament'], (cx) => {
    const { W, H, c, u, land } = cx
    const r = u * 0.12
    const mx = land ? W * 0.17 : W / 2
    const my = land ? H * 0.55 : H * 0.26
    const rw = r * 0.7
    return {
      background: PAPER,
      under: [
        bar(mx - r * 1.1, -2, mx - r * 0.1, my - r * 0.6, rw, c.main, false),
        bar(mx + r * 1.1, -2, mx + r * 0.1, my - r * 0.6, rw, c.mainDeep, false),
        circle(P().dot, mx, my, r, c.accent),
        ring(mx, my, r * 0.72, PAPER, 0.5),
      ],
      safe: land ? { x: W * 0.32, y: H * 0.14, w: W * 0.62, h: H * 0.72 } : { x: W * 0.08, y: H * 0.42, w: W * 0.84, h: H * 0.5 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),

  // ===== outdoor
  themed('mountain', 'outdoor', ['산', '등산', '산악회', '산행', '트레킹', 'mountain', 'hiking', 'trekking'], (cx) => {
    const { W, H, b, c, u } = cx
    const peak = (x: number, height: number, size: number, fill: string, snow: boolean): El[] => {
      const d = size / Math.SQRT2
      const apex = H - height
      const els: El[] = [diamond(x, apex + d, size, fill)]
      if (snow) els.push(diamond(x, apex + (size * 0.28) / Math.SQRT2, size * 0.28, PAPER))
      return els
    }
    const ph = H * 0.4
    return {
      background: PAPER,
      under: [
        circle(P().dot, W * 0.8, H - ph * 1.05, u * 0.07, c.accent),
        ...peak(W * 0.3, ph * 0.8, ph * 1.3, c.mainSoft, false),
        ...peak(W * 0.62, ph, ph * 1.45, c.main, true),
        ...peak(W * 0.95, ph * 0.6, ph, c.mainSoft, false),
        rect(P().band, -b, H - u * 0.05, W + 2 * b, u * 0.05 + b, c.mainDeep),
      ],
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: H - ph - u * 0.12 },
      ...onWhite(cx),
    }
  }),
  themed('camp', 'outdoor', ['캠프', '캠핑', '수련회', '밤', '텐트', 'camp', 'camping', 'night', 'tent'], (cx) => {
    const { W, H, b, c, u } = cx
    const gh = H * 0.16
    const gy = H - gh
    const ts = u * 0.3
    const tx = W * 0.75
    const rnd = seeded(7)
    const stars: El[] = []
    for (let i = 0; i < 9; i++) stars.push(faded(diamond(rnd() * W, rnd() * H * 0.5, u * 0.02, PAPER), 0.7))
    return {
      background: c.mainDeep,
      under: [
        ...stars,
        circle(P().dot, W - u * 0.14, u * 0.14, u * 0.07, PAPER),
        circle(P().dot, W - u * 0.11, u * 0.12, u * 0.065, c.mainDeep),
        diamond(W * 0.2, gy, u * 0.22, c.main),
        diamond(W * 0.3, gy, u * 0.16, c.main),
        diamond(tx, gy, ts, c.accent),
        diamond(tx, gy, ts * 0.35, c.mainDeep),
        rect(P().band, -b, gy, W + 2 * b, gh + b, c.main),
      ],
      safe: { x: W * 0.08, y: u * 0.1, w: W * 0.84, h: gy - ts * 0.75 - u * 0.12 },
      ...onDark(c.mainDeep),
    }
  }),
  themed('forest', 'outdoor', ['숲', '나무', '소풍', '야유회', '자연', 'forest', 'tree', 'picnic', 'nature'], (cx) => {
    const { W, H, b, c, u } = cx
    const gh = u * 0.07
    const gy = H - gh
    const r = u * 0.08
    const n = Math.max(4, Math.round(W / (r * 3)))
    const els: El[] = []
    const cols = [c.main, c.mainSoft, c.accent, c.main]
    for (let i = 0; i < n; i++) els.push(...tree(((i + 0.5) * W) / n, gy, r * (i % 2 ? 0.8 : 1), cols[i % cols.length]))
    return {
      background: c.mainPale,
      under: [...els, rect(P().band, -b, gy, W + 2 * b, gh + b, c.mainSoft)],
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: gy - r * 2.6 - u * 0.12 },
      ...onWhite(cx),
    }
  }, false),
  themed('wave', 'outdoor', ['바다', '파도', '여름', '해변', '워크숍', 'sea', 'wave', 'beach', 'summer'], (cx) => {
    const { W, H, c, u } = cx
    const r = u * 0.09
    const els: El[] = [circle(P().dot, W * 0.78, H - r * 2.6, u * 0.08, c.accent)]
    for (let x = -r; x < W + r * 2; x += r * 1.5) els.push(circle(P().dot, x, H - r * 0.55, r, c.mainSoft))
    for (let x = -r * 0.25; x < W + r * 2; x += r * 1.5) els.push(circle(P().dot, x, H + r * 0.2, r, c.main))
    return {
      background: PAPER,
      under: els,
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: H - r * 3.6 - u * 0.1 },
      ...onWhite(cx),
    }
  }, false),

  // ===== music
  themed('notes', 'music', ['음표', '음악회', '합창', '연주회', '공연', 'music', 'note', 'concert', 'choir'], (cx) => {
    const { W, H, b, c, u } = cx
    const sp = u * 0.035
    const top = H - u * 0.28
    const staff: El[] = []
    for (let i = 0; i < 5; i++) staff.push(rect(P().line, -b, top + i * sp, W + 2 * b, 0.3, c.mainSoft))
    const ns = sp * 1.05
    return {
      background: PAPER,
      under: [
        ...staff,
        ...note(W * 0.2, top + sp * 3, ns, c.main),
        ...note(W * 0.38, top + sp * 1.5, ns, c.accent, true),
        ...note(W * 0.58, top + sp * 2.5, ns, c.main),
        ...note(W * 0.8, top + sp * 1, ns, c.main, true),
      ],
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: top - sp * 3.5 - u * 0.08 },
      ...onWhite(cx),
    }
  }, false),
  themed('piano', 'music', ['피아노', '건반', '음악회', '연주회', 'piano', 'keys', 'recital'], (cx) => {
    const { W, H, b, c, u } = cx
    const kh = H * 0.22
    const y = H - kh
    const kw = u * 0.075
    const n = Math.ceil(W / kw) + 1
    const els: El[] = [rect(P().band, -b, y, W + 2 * b, kh + b, PAPER)]
    for (let i = 1; i < n; i++) els.push(rect(P().line, i * kw, y, 0.3, kh + b, GREY))
    for (let i = 0; i < n; i++) if (i % 7 !== 2 && i % 7 !== 6) els.push(rect(P().dot, (i + 1) * kw - kw * 0.3, y, kw * 0.6, kh * 0.6, INK, { radius: 0.4 }))
    els.push(rect(P().band, -b, y - 1.5, W + 2 * b, 1.5, c.main))
    return {
      background: c.mainPale,
      under: els,
      safe: { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: y - u * 0.14 },
      ...onWhite(cx),
    }
  }, false),
  themed('vinyl', 'music', ['레코드', 'LP', '음악', '공연', '파티', 'vinyl', 'record', 'music', 'dj'], (cx) => {
    const { W, H, c, u, land } = cx
    const r = u * 0.42
    const dx = land ? W - r * 0.35 : W / 2
    const dy = land ? H / 2 : H - r * 0.35
    const grooves: El[] = [0.9, 0.78, 0.66, 0.54].map((k) => ring(dx, dy, r * k, '#3a3f45', 0.3))
    return {
      background: PAPER,
      under: [circle(P().dot, dx, dy, r, DISC), ...grooves, circle(P().dot, dx, dy, r * 0.36, c.main), circle(P().dot, dx, dy, r * 0.05, PAPER)],
      safe: land ? { x: W * 0.07, y: H * 0.14, w: W - r * 0.65 - W * 0.12, h: H * 0.72 } : { x: W * 0.08, y: u * 0.08, w: W * 0.84, h: H - r * 1.4 - u * 0.14 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),
  themed('spotlight', 'music', ['무대', '조명', '공연', '연극', '시상식', 'stage', 'spotlight', 'theater', 'show'], (cx) => {
    const { W, H, b, c, u } = cx
    return {
      background: c.mainDeep,
      under: [
        faded(ellipse(W / 2, H * 0.32, W * 0.8, H * 1.1, PAPER), 0.08),
        faded(ellipse(W / 2, H * 0.4, W * 0.55, H * 0.8, PAPER), 0.08),
        faded(ellipse(W / 2, H - u * 0.08, W * 0.7, u * 0.12, c.mainSoft), 0.35),
        rect(P().band, -b, H - u * 0.04, W + 2 * b, u * 0.04 + b, c.accent),
      ],
      safe: { x: W * 0.1, y: u * 0.1, w: W * 0.8, h: H - u * 0.28 },
      ...onDark(c.mainDeep),
    }
  }, false),

  // ===== party
  themed('confetti', 'party', ['컨페티', '파티', '축하', '송년회', '생일', 'confetti', 'party', 'celebration'], (cx) => {
    const { W, H, c, u } = cx
    const rnd = seeded(11)
    const cols = [c.main, c.accent, c.mainSoft, c.accentSoft]
    const els: El[] = []
    let tries = 0
    while (els.length < 22 && tries++ < 400) {
      const x = rnd() * W
      const y = rnd() * H
      // keep the middle clear for the name
      if (x > W * 0.12 && x < W * 0.88 && y > H * 0.16 && y < H * 0.84) continue
      const col = cols[els.length % cols.length]
      const sz = u * (0.025 + rnd() * 0.03)
      els.push(rnd() > 0.5 ? { ...rect(P().dot, x, y, sz * 1.8, sz * 0.7, col, { radius: 0.3 }), rotation: Math.round(rnd() * 180) } : circle(P().dot, x, y, sz * 0.5, col))
    }
    return {
      background: PAPER,
      under: els,
      safe: { x: W * 0.14, y: H * 0.18, w: W * 0.72, h: H * 0.64 },
      ...onWhite(cx),
    }
  }, false),
  themed('garland', 'party', ['가랜드', '깃발', '파티', '축제', '환영', 'bunting', 'garland', 'festival', 'welcome'], (cx) => {
    const { W, H, b, c, u } = cx
    const ly = u * 0.08
    const fs = u * 0.13
    const n = Math.max(4, Math.round(W / (fs * 1.6)))
    const cols = [c.main, c.accent, c.mainSoft]
    const flags: El[] = []
    for (let i = 0; i < n; i++) flags.push(diamond(((i + 0.5) * W) / n, ly, fs, cols[i % 3]))
    return {
      background: PAPER,
      under: [...flags, rect(P().band, -b, -b, W + 2 * b, ly + b, PAPER), rect(P().line, -b, ly - 0.25, W + 2 * b, 0.5, SUB)],
      safe: { x: W * 0.08, y: ly + fs * 0.75 + u * 0.06, w: W * 0.84, h: H - ly - fs * 0.75 - u * 0.16 },
      ...onWhite(cx),
    }
  }, false),
  themed('dots', 'party', ['물방울', '도트', '귀여운', '파티', 'polka', 'dots', 'cute'], (cx) => {
    const { W, H, c, u } = cx
    const sp = u * 0.12
    const els: El[] = []
    for (let row = 0, y = 0; y < H + sp; row++, y += sp * 0.87) for (let x = row % 2 ? sp / 2 : 0; x < W + sp; x += sp) els.push(faded(circle(P().dot, x, y, u * 0.025, c.mainSoft), 0.45))
    const m = u * 0.12
    return {
      background: c.main,
      under: [...els, rect(P().card, m, m, W - 2 * m, H - 2 * m, PAPER, { radius: Math.min(5, u * 0.08) })],
      safe: { x: m + u * 0.06, y: m + u * 0.06, w: W - 2 * m - u * 0.12, h: H - 2 * m - u * 0.12 },
      ...onWhite(cx),
    }
  }, false),

  // ===== formal
  themed('laurel', 'formal', ['월계수', '시상식', '수상', '격식', '기념식', 'laurel', 'award', 'ceremony', 'formal'], (cx) => {
    const { W, H, c, u } = cx
    const ox = W / 2
    const oy = H * 0.52
    const R = Math.min(W * 0.44, H * 0.44)
    const els: El[] = []
    // two arcs of leaves, from the bottom up each side; each leaf lies along the arc
    for (let i = 0; i < 7; i++) {
      const deg = 112 + i * 17
      const a = (deg * Math.PI) / 180
      const col = i % 2 ? c.accent : c.main
      // a pair of leaves on each step, splayed out from the line of the arc
      for (const k of [-1, 1]) {
        const rr = R + k * u * 0.028
        const rot = Math.round(deg + 90 + k * 28)
        els.push(ellipse(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr, u * 0.085, u * 0.034, col, rot))
        els.push(ellipse(ox - Math.cos(a) * rr, oy + Math.sin(a) * rr, u * 0.085, u * 0.034, col, -rot))
      }
    }
    return {
      background: PAPER,
      under: els,
      safe: { x: ox - R * 0.72, y: oy - R * 0.8, w: R * 1.44, h: R * 1.5 },
      nameFamily: serif(),
      ...onWhite(cx),
    }
  }, false),

  // ===== club
  themed('heart', 'club', ['하트', '봉사', '나눔', '자원봉사', '동호회', 'heart', 'volunteer', 'charity'], (cx) => {
    const { W, H, c, u, land } = cx
    const hs = u * 0.24
    const hx = land ? W * 0.17 : W / 2
    const hy = land ? H / 2 : H * 0.2
    return {
      background: PAPER,
      under: [...heart(hx, hy, hs, c.main), ...heart(hx + hs * 0.65, hy - hs * 0.45, hs * 0.38, c.accent), ...heart(hx - hs * 0.6, hy + hs * 0.5, hs * 0.28, c.mainSoft)],
      safe: land ? { x: W * 0.33, y: H * 0.14, w: W * 0.61, h: H * 0.72 } : { x: W * 0.08, y: H * 0.38, w: W * 0.84, h: H * 0.54 },
      align: land ? 'left' : 'center',
      ...onWhite(cx),
    }
  }),

  // ===== season
  themed('spring', 'season', ['봄', '벚꽃', '꽃', '입학', 'spring', 'blossom', 'flower'], (cx) => {
    const { W, H, c, u } = cx
    const r = u * 0.08
    return {
      background: PAPER,
      under: [
        ...flower(W - r * 1.1, r * 1.1, r * 1.5, c.mainSoft, c.accent),
        ...flower(W - r * 3.2, r * 0.6, r, c.main, c.accentSoft),
        ...flower(r * 1.2, H - r * 1.2, r * 1.3, c.mainSoft, c.accent),
        ...flower(r * 3.1, H - r * 0.5, r * 0.8, c.main, c.accentSoft),
      ],
      safe: { x: W * 0.1, y: H * 0.18, w: W * 0.8, h: H * 0.64 },
      ...onWhite(cx),
    }
  }),
  themed('snow', 'season', ['겨울', '눈', '송년회', '연말', '크리스마스', 'winter', 'snow', 'christmas', 'year end'], (cx) => {
    const { W, H, c, u } = cx
    const rnd = seeded(5)
    const els: El[] = []
    for (let i = 0; i < 9; i++) {
      const x = rnd() * W
      const y = rnd() * H
      if (x > W * 0.15 && x < W * 0.85 && y > H * 0.2 && y < H * 0.8) continue
      els.push(...snowflake(x, y, u * (0.04 + rnd() * 0.04), PAPER).map((e) => faded(e, 0.85)))
    }
    for (let i = 0; i < 14; i++) els.push(faded(circle(P().dot, rnd() * W, rnd() * H, u * 0.012, PAPER), 0.6))
    return {
      background: c.mainDeep,
      under: els,
      safe: { x: W * 0.14, y: H * 0.2, w: W * 0.72, h: H * 0.6 },
      ...onDark(c.mainDeep),
    }
  }, false),
]

/** every ready-made design, plain ones first */
// the clean designs come first: they suit most events
export const ALL_TEMPLATES: DesignTemplate[] = [...CLEAN_TEMPLATES, ...DESIGN_TEMPLATES, ...THEME_TEMPLATES]

/** templates matching the search words and category ('' = all) */
export function filterTemplates(query: string, cat: string): DesignTemplate[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return ALL_TEMPLATES.filter((t) => {
    if (cat && t.cat !== cat) return false
    if (!words.length) return true
    const hay = [t.id, s.tpl.names[t.id] ?? '', s.tpl.cats[t.cat] ?? '', ...t.tags].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
