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
const GREY = '#d1d5db'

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

function snowflake(cx: number, cy: number, r: number, color: string): El[] {
  const t = Math.max(0.35, r * 0.12)
  return [0, 60, 120].map((deg) => {
    const a = (deg * Math.PI) / 180
    return bar(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, t, color)
  })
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
      // text kept a little smaller than the other themes: the serif name reads heavy at full size
      safe: { x, y: u * 0.1 + (H - u * 0.24) * 0.08, w: W - x - u * 0.08, h: (H - u * 0.24) * 0.84 },
      align: 'left',
      nameFamily: serif(),
      ...onWhite(cx),
    }
  }),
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
