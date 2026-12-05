import { lang, s } from '../i18n'
import { defaultFamily } from '../lib/fonts'
import type { El, ShapeEl } from './types'
import { circle, INK, mix, PAPER, photo, qr, rect, serif, SUB, text, tok, type Build, type Ctx, type DesignTemplate } from './designTemplates'

/** title and team on one line, the way people write it: "기획팀 팀장" in Korean, Chinese and Japanese, "Manager, Planning" elsewhere */
function roleLine(title: string | null, org: string | null): string {
  const east = /^(ko|ja|zh)/.test(lang)
  const parts = (east ? [org, title] : [title, org]).filter(Boolean).map((k) => tok(k!))
  return parts.join(east ? ' ' : ', ')
}

// Quiet, printed-stationery designs: a white card, lots of air, one band or rule
// in the brand colour, the name large, small letter-spaced lines for the rest.
// Their backs are one of two kinds:
// - the day's schedule (rows of time + item, each its own text box so it is easy
//   to change) and the person's name again, since tags on a lanyard turn around;
// - the person's contact side: name, title, email and a QR code that saves them
//   as a phone contact.
// The list at the bottom (ORDER) mixes the two kinds.

const RULE = '#dfe3e8'
const CREAM = '#faf7f1'
/** warm white for the framed card, ivory for the volunteer card */
const WARM = '#fbfaf6'
const IVORY = '#f7f3e8'
const P = () => s.tpl.part

const rot = <T extends El>(el: T, deg: number): T => ({ ...el, rotation: deg })
const fade = <T extends El>(el: T, opacity: number): T => ({ ...el, opacity })
/** a colour partway towards the background it sits on, for lines that should stay quiet */
const fadeHex = (col: string, bg: string, t: number) => mix(col, bg, t)
const ring = (cx: number, cy: number, r: number, stroke: string, width: number): ShapeEl => rect(P().dot, cx - r, cy - r, 2 * r, 2 * r, null, { shape: 'ellipse', stroke, strokeWidth: width })
const ellipse = (cx: number, cy: number, w: number, h: number, fill: string): ShapeEl => rect(P().dot, cx - w / 2, cy - h / 2, w, h, fill, { shape: 'ellipse' })
/** heavy display face for one big word (Korean: Black Han Sans; elsewhere the default face at its heaviest) */
const display = () => (!__OFFLINE__ && lang === 'ko' ? 'BlackHanSans' : defaultFamily())
const displayWeight = () => (!__OFFLINE__ && lang === 'ko' ? 400 : 900)

/** fine corner brackets at the two lower corners */
function corners(cx: Ctx, color: string): El[] {
  const { W, H, u } = cx
  const m = u * 0.07
  const l = u * 0.07
  const t = 0.35
  return [
    rect(P().line, m, H - m - t, l, t, color),
    rect(P().line, m, H - m - l, t, l, color),
    rect(P().line, W - m - l, H - m - t, l, t, color),
    rect(P().line, W - m - t, H - m - l, t, l, color),
  ]
}
/** a row of circles hanging under a band, so its lower edge reads as scalloped */
function scallop(cx: Ctx, y: number, fill: string, scale = 1): El[] {
  const { W, u } = cx
  const r = u * 0.045 * scale
  const n = Math.ceil(W / (r * 2)) + 1
  return Array.from({ length: n }, (_, i) => circle(P().dot, i * r * 2, y, r, fill))
}
/** a few small dots in a row, centred on x */
function dots(cx: Ctx, x: number, y: number, colors: string[]): El[] {
  const r = cx.u * 0.016
  const gap = r * 3.2
  const x0 = x - ((colors.length - 1) * gap) / 2
  return colors.map((col, i) => circle(P().dot, x0 + i * gap, y, r, col))
}

/** a short letter-spaced label; Korean, Japanese and Chinese get less spacing, wide gaps break their words apart */
function label(name: string, content: string, x: number, y: number, w: number, h: number, color: string, o: { align?: 'left' | 'center' | 'right'; weight?: number; tracking?: number; family?: string; latin?: boolean } = {}): El {
  const tr = o.tracking ?? 140
  const cjk = !o.latin && /^(ko|ja|zh)/.test(lang)
  return text(name, content, x, y, w, h, { color, weight: o.weight ?? 600, tracking: cjk ? Math.round(tr * 0.35) : tr, align: o.align, family: o.family })
}
const hair = (x: number, y: number, w: number, color = RULE, t = 0.25) => rect(P().line, x, y, w, t, color)

/** a column's text, or nothing when that column is not used */
const field = (cx: Ctx, k: 'name' | 'org' | 'title' | 'email') => cx.f[k]

/**
 * The schedule: a small heading, a rule, then one row per item.
 * Rows are spaced evenly in the box but never taller than a comfortable line.
 */
function schedule(cx: Ctx, x: number, y: number, w: number, h: number, o: { head: string; time: string; family?: string; ink?: string; rule?: string }): El[] {
  const rows = s.tpl.programRows
  const headH = Math.min(cx.u * 0.06, h * 0.12)
  const out: El[] = [label(P().program, s.tpl.programTitle, x, y, w, headH, o.head, { align: 'left', tracking: 160 }), hair(x, y + headH + cx.u * 0.02, w, o.rule)]
  const top = y + headH + cx.u * 0.045
  const rowH = Math.min((y + h - top) / rows.length, cx.u * 0.11)
  // wide enough for '09:30' plus a gap at the row's size
  const tw = Math.max(w * 0.22, rowH * 1.8)
  rows.forEach(([time, item], i) => {
    const ry = top + i * rowH + rowH * 0.18
    out.push(text(`${P().time} ${i + 1}`, time, x, ry, tw, rowH * 0.64, { color: o.time, weight: 700, align: 'left' }))
    out.push(text(`${P().program} ${i + 1}`, item, x + tw, ry, w - tw, rowH * 0.64, { color: o.ink ?? INK, weight: 500, align: 'left', family: o.family }))
  })
  return out
}

/**
 * Back face shared by the clean designs: event name and date at the top,
 * the schedule, the person's name at the foot.
 * `top` leaves room for the front's band, which the back repeats.
 */
function scheduleBack(
  cx: Ctx,
  o: { top?: number; inset?: number; head: string; time: string; background?: string; family?: string; deco?: El[]; ink?: string; sub?: string; rule?: string; foot?: number },
): ReturnType<Build> {
  const { W, H, u } = cx
  const ink = o.ink ?? INK
  const sub = o.sub ?? SUB
  const inset = o.inset ?? 0
  const name = field(cx, 'name')
  const els: El[] = [...(o.deco ?? [])]
  const top = o.top ?? 0
  if (cx.land) {
    // event and name on the left, schedule on the right
    const mx = W * 0.07 + inset
    const lw = W * 0.36
    const y0 = top + inset + H * 0.12
    els.push(text(P().event, s.tpl.event, mx, y0, lw, H * 0.14, { color: ink, weight: 800, align: 'left', lines: 2, family: o.family }))
    els.push(label(P().eventSub, s.tpl.eventSub, mx, y0 + H * 0.15, lw, H * 0.06, sub, { align: 'left', weight: 500, tracking: 20 }))
    if (name) {
      els.push(hair(mx, H * 0.72 - inset, lw * 0.5, o.rule))
      els.push(text(name, tok(name), mx, H * 0.75 - inset, lw, H * 0.11, { color: ink, weight: 700, align: 'left', family: o.family }))
    }
    const sx = mx + lw + W * 0.06
    els.push(...schedule(cx, sx, y0, W - sx - mx, H - y0 - H * 0.1 - inset, { ...o, ink }))
    return { background: o.background ?? PAPER, elements: els }
  }
  const mx = W * 0.1 + inset
  const w = W - 2 * mx
  const y0 = top + inset + u * 0.1
  els.push(text(P().event, s.tpl.event, mx, y0, w, u * 0.1, { color: ink, weight: 800, align: 'left', family: o.family }))
  els.push(label(P().eventSub, s.tpl.eventSub, mx, y0 + u * 0.11, w, u * 0.05, sub, { align: 'left', weight: 500, tracking: 20 }))
  const sy = y0 + u * 0.22
  const foot = (o.foot ?? (name ? u * 0.2 : u * 0.08)) + inset
  els.push(...schedule(cx, mx, sy, w, H - sy - foot, { ...o, ink }))
  if (name) {
    els.push(hair(mx, H - inset - u * 0.17, w, o.rule))
    els.push(text(name, tok(name), mx, H - inset - u * 0.145, w, u * 0.08, { color: ink, weight: 700, align: 'left', family: o.family }))
  }
  return { background: o.background ?? PAPER, elements: els }
}

/** a contact card for phones (vCard); empty columns are simply left blank */
function vcard(cx: Ctx): string {
  const [name, org, title, email] = (['name', 'org', 'title', 'email'] as const).map((k) => field(cx, k))
  const lines = ['BEGIN:VCARD', 'VERSION:3.0']
  if (name) lines.push(`N:;${tok(name)};;;`, `FN:${tok(name)}`)
  if (org) lines.push(`ORG:${tok(org)}`)
  if (title) lines.push(`TITLE:${tok(title)}`)
  if (email) lines.push(`EMAIL:${tok(email)}`)
  lines.push('END:VCARD')
  return lines.join('\n')
}

/**
 * Back face with the person's details: name, title and organisation, email, and a QR
 * code that saves them as a contact. The code always sits on white so phones read it.
 */
function contactBack(
  cx: Ctx,
  o: { accent: string; background?: string; ink?: string; sub?: string; rule?: string; deco?: El[]; top?: number; inset?: number; bottom?: number },
): ReturnType<Build> {
  const { W, H, u } = cx
  const ink = o.ink ?? INK
  const sub = o.sub ?? SUB
  const inset = o.inset ?? 0
  const top = (o.top ?? 0) + inset
  const bottom = (o.bottom ?? 0) + inset
  const name = field(cx, 'name')
  const title = field(cx, 'title')
  const org = field(cx, 'org')
  const email = field(cx, 'email')
  const els: El[] = [...(o.deco ?? [])]
  const line = roleLine(title, org)
  const onWhite = !o.background || o.background === PAPER
  const tile = (x: number, y: number, q: number) => {
    const pad = q * 0.08
    if (!onWhite) els.push(rect(P().card, x - pad, y - pad, q + 2 * pad, q + 2 * pad, PAPER, { radius: Math.min(2, q * 0.06) }))
    els.push(qr(P().qr, vcard(cx), x, y, q, INK))
  }
  if (cx.land) {
    const mx = W * 0.08 + inset
    const q = Math.min(H * 0.44, W * 0.3)
    const qx = W - mx - q
    const qy = top + (H - top - bottom - q) / 2 - u * 0.05
    const lw = qx - mx - W * 0.06
    let y = top + H * 0.2
    if (name) els.push(text(name, tok(name), mx, y, lw, H * 0.15, { color: ink, weight: 800, align: 'left' }))
    y += H * 0.18
    if (line) els.push(label(title ?? org!, line, mx, y, lw, u * 0.05, sub, { align: 'left', weight: 500, tracking: 40 }))
    els.push(hair(mx, H * 0.56, lw * 0.5, o.rule))
    if (email) els.push(text(email, tok(email), mx, H * 0.62, lw, u * 0.06, { color: ink, weight: 500, align: 'left' }))
    tile(qx, qy, q)
    els.push(label(P().qr, s.tpl.saveContact, qx - q * 0.2, qy + q + u * 0.05, q * 1.4, u * 0.035, o.accent, { weight: 700, tracking: 160 }))
    return { background: o.background ?? PAPER, elements: els }
  }
  const mx = W * 0.1 + inset
  const w = W - 2 * mx
  let y = top + u * 0.14
  if (name) els.push(text(name, tok(name), mx, y, w, u * 0.12, { color: ink, weight: 800, align: 'left' }))
  y += u * 0.15
  if (line) els.push(label(title ?? org!, line, mx, y, w, u * 0.05, sub, { align: 'left', weight: 500, tracking: 40 }))
  y += u * 0.1
  els.push(hair(mx, y, w, o.rule))
  if (email) els.push(text(email, tok(email), mx, y + u * 0.05, w, u * 0.06, { color: ink, weight: 500, align: 'left' }))
  const q = Math.min(w * 0.46, H * 0.3)
  const qy = H - bottom - u * 0.12 - q
  tile(mx + (onWhite ? 0 : q * 0.08), qy, q)
  els.push(label(P().qr, s.tpl.saveContact, mx + q + u * 0.08, qy + q - u * 0.04, w - q - u * 0.08, u * 0.035, o.accent, { align: 'left', weight: 700, tracking: 160 }))
  return { background: o.background ?? PAPER, elements: els }
}

const CLEAN: { id: string; cat: string; tags: string[]; build: Build; back: Build }[] = [
  {
    // a greeting band across the top, the name large on white
    id: 'hello',
    cat: 'basic',
    tags: ['헬로', '인사', '스티커', 'hello', 'greeting', 'sticker'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const bandH = H * (cx.land ? 0.3 : 0.24)
      const mx = W * 0.08
      const els: El[] = [
        rect(P().band, -b, -b, W + 2 * b, bandH + b, c.main),
        label(P().greet, s.tpl.hello, mx, bandH * 0.18, W - 2 * mx, bandH * 0.42, c.onMain, { weight: 800, tracking: 220, latin: /^[A-Z ]+$/.test(s.tpl.hello) }),
        label(P().greet, s.tpl.myNameIs, mx, bandH * 0.62, W - 2 * mx, bandH * 0.22, c.onMain, { weight: 400, tracking: 40 }),
      ]
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const body = H - bandH
      if (name) els.push(text(name, tok(name), mx, bandH + body * 0.2, W - 2 * mx, body * 0.32, { color: INK, weight: 800 }))
      if (title) els.push(label(title, tok(title), mx, bandH + body * 0.56, W - 2 * mx, body * 0.09, SUB, { weight: 500, tracking: 60 }))
      if (org) els.push(label(org, tok(org), mx, bandH + body * 0.68, W - 2 * mx, body * 0.08, c.mainText, { weight: 700, tracking: 120 }))
      els.push(rect(P().line, (W - u * 0.12) / 2, H - u * 0.09, u * 0.12, 0.8, c.accent, { radius: 0.4 }))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, H, b, c } = cx
      const bandH = H * (cx.land ? 0.1 : 0.06)
      return scheduleBack(cx, { top: bandH, head: c.mainText, time: c.mainText, deco: [rect(P().band, -b, -b, W + 2 * b, bandH + b, c.main)] })
    },
  },
  {
    // conference lanyard: a thin band with the event, the name in the middle, the date at the foot
    id: 'summit',
    cat: 'conference',
    tags: ['컨퍼런스', '학회', '세미나', '목걸이', 'conference', 'summit', 'lanyard'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const bandH = Math.max(H * 0.09, u * 0.11)
      const mx = W * 0.1
      const w = W - 2 * mx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const els: El[] = [
        rect(P().band, -b, -b, W + 2 * b, bandH + b, c.mainDeep),
        label(P().event, s.tpl.event, mx, bandH * 0.3, w, bandH * 0.42, c.onDeep, { weight: 700, tracking: 180 }),
      ]
      const mid = bandH + (H - bandH) * (cx.land ? 0.42 : 0.4)
      const nameH = (H - bandH) * (cx.land ? 0.28 : 0.2)
      if (org) els.push(label(org, tok(org), mx, mid - nameH / 2 - u * 0.09, w, u * 0.055, c.mainText, { weight: 700, tracking: 160 }))
      if (name) els.push(text(name, tok(name), mx, mid - nameH / 2, w, nameH, { color: INK, weight: 800 }))
      if (title) els.push(label(title, tok(title), mx, mid + nameH / 2 + u * 0.03, w, u * 0.05, SUB, { weight: 500, tracking: 140 }))
      els.push(hair(mx, H - u * 0.15, w))
      els.push(label(P().eventSub, s.tpl.eventSub, mx, H - u * 0.12, w, u * 0.045, SUB, { weight: 600, tracking: 160 }))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, H, b, c, u } = cx
      const bandH = Math.max(H * 0.09, u * 0.11) * 0.45
      return scheduleBack(cx, { top: bandH, head: c.mainText, time: c.mainDeep, deco: [rect(P().band, -b, -b, W + 2 * b, bandH + b, c.mainDeep)] })
    },
  },
  {
    // copper-framed card: a fine frame in the accent colour, a small greeting, a serif name, the event at the foot
    id: 'gallery',
    cat: 'conference',
    tags: ['액자', '테두리', '명조', '전시', '갤러리', 'frame', 'gallery', 'serif', 'exhibition'],
    build: (cx) => {
      const { W, H, c, u } = cx
      const m = u * 0.06
      const mx = W * 0.14
      const w = W - 2 * mx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const mid = H * (cx.land ? 0.44 : 0.42)
      const nameH = H * (cx.land ? 0.15 : 0.1)
      const els: El[] = [
        rect(P().frame, m, m, W - 2 * m, H - 2 * m, null, { stroke: c.accent, strokeWidth: 0.45 }),
        label(P().greet, s.tpl.hello, mx, mid - nameH / 2 - u * 0.085, w, u * 0.06, INK, { weight: 800, tracking: 60, latin: /^[A-Z ]+$/.test(s.tpl.hello) }),
      ]
      if (name) els.push(text(name, tok(name), mx, mid - nameH / 2, w, nameH, { color: INK, weight: 400, family: serif() }))
      const line = roleLine(title, org)
      if (line) els.push(label(title ?? org!, line, mx, mid + nameH / 2 + u * 0.03, w, u * 0.04, INK, { weight: 600, tracking: 160 }))
      els.push(label(P().event, s.tpl.event, mx, H - m - u * 0.085, w, u * 0.038, c.mainText, { weight: 600, tracking: 240 }))
      return { background: WARM, elements: els }
    },
    back: (cx) => {
      const { W, H, c, u } = cx
      const m = u * 0.06
      return scheduleBack(cx, { inset: m, head: c.accent, time: c.mainText, background: WARM, deco: [rect(P().frame, m, m, W - 2 * m, H - 2 * m, null, { stroke: c.accent, strokeWidth: 0.45 })] })
    },
  },
  {
    // volunteers and helpers: a dark header with a greeting and a big word, a fine accent rule, a cream body
    id: 'volunteer',
    cat: 'club',
    tags: ['봉사', '자원봉사', '도우미', '안내', 'volunteer', 'helper', 'guide'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const headH = H * (cx.land ? 0.42 : 0.3)
      const mx = W * 0.09
      const w = W - 2 * mx
      const word = title ? tok(title) : s.tpl.crew
      const els: El[] = [
        rect(P().band, -b, -b, W + 2 * b, headH + b, c.mainDeep),
        rect(P().line, -b, headH, W + 2 * b, Math.max(0.9, u * 0.016), c.accent),
        fade(ring(W - mx - u * 0.1, headH * 0.38, u * 0.1, c.onDeep, 0.35), 0.35),
        fade(ring(W - mx - u * 0.1, headH * 0.38, u * 0.075, c.onDeep, 0.25), 0.35),
        label(P().greet, s.tpl.hello, mx, headH * 0.36, w * 0.6, headH * 0.15, c.onDeep, { align: 'left', weight: 400, tracking: 120, latin: /^[A-Z ]+$/.test(s.tpl.hello) }),
        text(title ?? P().greet, word, mx, headH * 0.54, w * 0.78, headH * 0.3, { color: c.onDeep, weight: 800, align: 'left' }),
      ]
      const body = H - headH
      if (name) els.push(text(name, tok(name), mx, headH + body * (cx.land ? 0.22 : 0.26), w, body * (cx.land ? 0.3 : 0.2), { color: INK, weight: 700, align: 'left' }))
      if (org) els.push(label(org, tok(org), mx, headH + body * (cx.land ? 0.58 : 0.5), w, u * 0.05, SUB, { align: 'left', weight: 500, tracking: 60 }))
      els.push(...corners(cx, c.accent))
      return { background: IVORY, elements: els }
    },
    back: (cx) => {
      const { W, H, b, c, u } = cx
      const headH = H * (cx.land ? 0.1 : 0.06)
      return scheduleBack(cx, {
        top: headH,
        head: c.mainText,
        time: c.mainDeep,
        background: IVORY,
        deco: [rect(P().band, -b, -b, W + 2 * b, headH + b, c.mainDeep), rect(P().line, -b, headH, W + 2 * b, Math.max(0.9, u * 0.016), c.accent)],
      })
    },
  },
  {
    // staff on the day: the whole card in the main colour, a rounded inner border, a huge word, the name on a white strip
    id: 'crew',
    cat: 'club',
    tags: ['스태프', '진행요원', '크루', '운영', 'staff', 'crew'],
    build: (cx) => {
      const { W, H, c, u } = cx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const ink = c.onMain
      const m = u * 0.05
      const ix = m + u * 0.06
      const iw = W - 2 * ix
      const word = title ? tok(title) : s.tpl.crew
      // the block (greeting, word, name strip) sits centred between the top and the event line
      const r1 = H * (cx.land ? 0.17 : 0.25)
      const r2 = r1 + H * (cx.land ? 0.1 : 0.07)
      const wordH = H * (cx.land ? 0.34 : 0.27)
      const stripY = r2 + wordH + H * 0.02
      const stripH = H * (cx.land ? 0.13 : 0.075)
      const els: El[] = [
        rect(P().frame, m, m, W - 2 * m, H - 2 * m, null, { stroke: ink, strokeWidth: Math.max(0.8, u * 0.014), radius: u * 0.05 }),
        rect(P().line, ix, r1, iw, 0.35, ink),
        rect(P().line, ix, r2, iw, 0.35, ink),
        label(P().greet, s.tpl.hello, ix, r1 + (r2 - r1) * 0.22, iw, (r2 - r1) * 0.56, ink, { weight: 700, tracking: 320, latin: /^[A-Z ]+$/.test(s.tpl.hello) }),
        text(title ?? P().greet, word, ix, r2 + H * 0.01, iw, wordH, { color: ink, weight: displayWeight(), family: display() }),
        rect(P().band, m, stripY, W - 2 * m, stripH, PAPER),
      ]
      if (name) els.push(label(name, tok(name), ix, stripY + stripH * 0.16, iw, stripH * 0.68, INK, { weight: 700, tracking: 120 }))
      els.push(label(P().event, s.tpl.event, ix, H - m - u * 0.11, iw, u * 0.045, ink, { weight: 600, tracking: 220 }))
      return { background: c.main, elements: els }
    },
    back: (cx) => {
      const { W, H, c, u } = cx
      const m = u * 0.05
      return scheduleBack(cx, {
        inset: m,
        head: c.onMain,
        time: c.onMain,
        ink: c.onMain,
        sub: c.onMain,
        rule: c.onMain,
        background: c.main,
        deco: [rect(P().frame, m, m, W - 2 * m, H - 2 * m, null, { stroke: c.onMain, strokeWidth: Math.max(0.8, u * 0.014), radius: u * 0.05 })],
      })
    },
  },
  {
    // first week at work: a dark card, a small mark, a tilted accent band with the greeting, the name in light capitals
    id: 'starter',
    cat: 'business',
    tags: ['신입', '온보딩', '연수', '워크숍', '입사', 'onboarding', 'new hire', 'workshop', 'starter'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const bg = c.mainDeep
      const ink = c.onDeep
      const mx = W * 0.1
      const w = W - 2 * mx
      const tilt = cx.land ? -4 : -7
      const bandY = H * (cx.land ? 0.3 : 0.33)
      const bandH = H * (cx.land ? 0.17 : 0.11)
      const mk = u * 0.075
      const els: El[] = [
        ring(mx + mk, H * 0.11 + mk, mk, c.accent, Math.max(0.7, u * 0.013)),
        ring(mx + mk, H * 0.11 + mk, mk * 0.55, c.accent, Math.max(0.7, u * 0.013)),
        circle(P().dot, mx + mk, H * 0.11 + mk, mk * 0.18, c.accent),
        rot(rect(P().band, -b - W * 0.1, bandY, W * 1.2 + 2 * b, bandH, c.accent), tilt),
        rot(label(P().greet, s.tpl.hello, mx - W * 0.02, bandY + bandH * 0.2, W * 0.8, bandH * 0.6, c.onAccent, { align: 'left', weight: 800, tracking: 100, latin: /^[A-Z ]+$/.test(s.tpl.hello) }), tilt),
        rect(P().line, mx, H * (cx.land ? 0.56 : 0.53), w, 0.3, fadeHex(c.accent, bg, 0.5)),
      ]
      const ny = H * (cx.land ? 0.6 : 0.57)
      const nh = H * (cx.land ? 0.15 : 0.085)
      if (name) els.push(text(name, tok(name), mx, ny, w, nh, { color: ink, weight: 400, align: 'left', tracking: 40 }))
      const line = roleLine(title, org)
      if (line) els.push(label(title ?? org!, line, mx, ny + nh + u * 0.02, w, u * 0.042, c.accent, { align: 'left', weight: 600, tracking: 140 }))
      els.push(label(P().event, s.tpl.event, mx, H * (cx.land ? 0.86 : 0.8), w, u * 0.04, ink, { align: 'left', weight: 500, tracking: 200 }))
      return { background: bg, elements: els }
    },
    back: (cx) => {
      const { c } = cx
      return contactBack(cx, { accent: c.accent, ink: c.onDeep, sub: c.onDeep, rule: fadeHex(c.accent, c.mainDeep, 0.5), background: c.mainDeep })
    },
  },
  {
    // a round photo for each person, a fine ring around it, the name under it
    id: 'profile',
    cat: 'basic',
    tags: ['사진', '얼굴', '프로필', 'photo', 'picture', 'face', 'profile'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const barH = Math.max(1.4, u * 0.03)
      const els: El[] = []
      if (cx.land) {
        const d = H * 0.56
        const px = W * 0.08
        const py = (H - d) / 2 - barH / 2
        const tx = px + d + W * 0.07
        els.push(ring(px + d / 2, py + d / 2, d / 2 + u * 0.03, c.accent, 0.35), photo(px, py, d, d, true))
        if (org) els.push(label(org, tok(org), tx, py + d * 0.08, W - tx - px, u * 0.05, c.mainText, { align: 'left', weight: 700, tracking: 120 }))
        if (name) els.push(text(name, tok(name), tx, py + d * 0.26, W - tx - px, d * 0.34, { color: INK, weight: 800, align: 'left' }))
        if (title) els.push(label(title, tok(title), tx, py + d * 0.7, W - tx - px, u * 0.055, SUB, { align: 'left', weight: 500, tracking: 40 }))
      } else {
        const d = Math.min(W * 0.46, H * 0.32)
        const py = H * 0.13
        const mx = W * 0.1
        els.push(ring(W / 2, py + d / 2, d / 2 + u * 0.035, c.accent, 0.35), photo((W - d) / 2, py, d, d, true))
        let y = py + d + u * 0.12
        if (org) {
          els.push(label(org, tok(org), mx, y, W - 2 * mx, u * 0.05, c.mainText, { weight: 700, tracking: 140 }))
          y += u * 0.08
        }
        if (name) els.push(text(name, tok(name), mx, y, W - 2 * mx, H * 0.13, { color: INK, weight: 800 }))
        if (title) els.push(label(title, tok(title), mx, y + H * 0.15, W - 2 * mx, u * 0.055, SUB, { weight: 500, tracking: 40 }))
      }
      els.push(rect(P().band, -b, H - barH, W + 2 * b, barH + b, c.main))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, H, b, c, u } = cx
      const barH = Math.max(1.4, u * 0.03)
      return contactBack(cx, { accent: c.mainText, bottom: barH, deco: [rect(P().band, -b, H - barH, W + 2 * b, barH + b, c.main)] })
    },
  },
  {
    // kindergarten and school: a warm sun in the corner, soft hills at the foot, the class on a rounded label
    id: 'sunny',
    cat: 'kids',
    tags: ['유치원', '어린이집', '어린이', '소풍', '해', 'kids', 'kindergarten', 'sun', 'picnic'],
    build: (cx) => {
      const { W, H, c, u } = cx
      const name = field(cx, 'name')
      const org = field(cx, 'org')
      const title = field(cx, 'title')
      const mx = W * 0.1
      const w = W - 2 * mx
      const sun = u * 0.24
      const els: El[] = [
        circle(P().dot, W - u * 0.06, u * 0.06, sun * 1.45, mix(c.accent, PAPER, 0.82)),
        circle(P().dot, W - u * 0.06, u * 0.06, sun, mix(c.accent, PAPER, 0.35)),
        ellipse(W * 0.2, H + u * 0.06, W * 0.95, u * 0.42, mix(c.main, PAPER, 0.7)),
        ellipse(W * 0.85, H + u * 0.1, W * 0.9, u * 0.42, mix(c.main, PAPER, 0.45)),
      ]
      const pillH = u * (cx.land ? 0.13 : 0.11)
      const pillW = Math.min(w * 0.62, u * 0.62)
      const pillY = H * (cx.land ? 0.14 : 0.18)
      if (org) {
        els.push(rect(P().card, mx, pillY, pillW, pillH, c.main, { radius: pillH / 2 }))
        els.push(text(org, tok(org), mx + pillH * 0.4, pillY + pillH * 0.18, pillW - pillH * 0.8, pillH * 0.64, { color: c.onMain, weight: 700 }))
      }
      const ny = pillY + pillH + H * (cx.land ? 0.08 : 0.08)
      const nh = H * (cx.land ? 0.3 : 0.2)
      if (name) els.push(text(name, tok(name), mx, ny, w, nh, { color: INK, weight: 800, align: 'left' }))
      if (title) els.push(label(title, tok(title), mx, ny + nh + u * 0.02, w, u * 0.06, c.mainText, { align: 'left', weight: 600, tracking: 40 }))
      return { background: '#fffcf5', elements: els }
    },
    back: (cx) => {
      const { W, H, c, u } = cx
      return scheduleBack(cx, {
        head: c.mainText,
        time: c.mainText,
        background: '#fffcf5',
        deco: [ellipse(W * 0.2, H + u * 0.12, W * 0.95, u * 0.3, mix(c.main, PAPER, 0.75)), ellipse(W * 0.85, H + u * 0.15, W * 0.9, u * 0.3, mix(c.main, PAPER, 0.55))],
        foot: u * 0.08,
      })
    },
  },
  {
    // school and kids: a soft band with a scalloped edge, a greeting, the name large
    id: 'pocket',
    cat: 'kids',
    tags: ['학교', '반', '어린이', '새학기', '구름', 'school', 'class', 'kids', 'cloud'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const name = field(cx, 'name')
      const org = field(cx, 'org')
      const title = field(cx, 'title')
      const mx = W * 0.1
      const w = W - 2 * mx
      const bandH = H * (cx.land ? 0.3 : 0.26)
      const pale = mix(c.main, PAPER, 0.84)
      const els: El[] = [rect(P().band, -b, -b, W + 2 * b, bandH + b, pale), ...scallop(cx, bandH, pale)]
      els.push(label(P().greet, s.tpl.hello, mx, bandH * 0.3, w, bandH * 0.3, c.mainText, { weight: 800, tracking: 200, latin: /^[A-Z ]+$/.test(s.tpl.hello) }))
      els.push(...dots(cx, W / 2, bandH * 0.78, [c.main, c.accent, mix(c.main, PAPER, 0.4), mix(c.accent, PAPER, 0.35)]))
      const body = H - bandH
      if (name) els.push(text(name, tok(name), mx, bandH + body * (cx.land ? 0.22 : 0.24), w, body * (cx.land ? 0.34 : 0.28), { color: INK, weight: 800 }))
      if (org) els.push(label(org, tok(org), mx, bandH + body * (cx.land ? 0.64 : 0.6), w, u * 0.06, c.mainText, { weight: 700, tracking: 60 }))
      if (title) els.push(label(title, tok(title), mx, bandH + body * (cx.land ? 0.78 : 0.7), w, u * 0.05, SUB, { weight: 500, tracking: 40 }))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, b, c, H } = cx
      const bandH = H * (cx.land ? 0.1 : 0.07)
      const pale = mix(c.main, PAPER, 0.84)
      return scheduleBack(cx, { top: bandH, head: c.mainText, time: c.mainText, deco: [rect(P().band, -b, -b, W + 2 * b, bandH + b, pale), ...scallop(cx, bandH, pale, 0.6)] })
    },
  },
  {
    // sports day: the team colour across the card, two fine stripes running off the corner, the name on a white panel
    id: 'team',
    cat: 'sports',
    tags: ['체육대회', '운동회', '팀', '청팀', '백팀', '유니폼', 'sports', 'team', 'jersey'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const name = field(cx, 'name')
      const org = field(cx, 'org')
      const title = field(cx, 'title')
      const panelH = H * (cx.land ? 0.36 : 0.3)
      const mx = W * 0.09
      const w = W - 2 * mx
      const ink = c.onMain
      const word = title ? tok(title) : s.tpl.team
      const sw = u * 0.035
      const els: El[] = [
        // two stripes running off the top-right corner, clear of the big word
        rot(rect(P().line, W * 0.7, H * 0.03, W * 0.7, sw, c.accent), -32),
        rot(rect(P().line, W * 0.72, H * 0.03 + sw * 2.6, W * 0.7, sw * 0.5, fadeHex(ink, c.main, 0.65)), -32),
        label(P().event, s.tpl.event, mx, H * 0.08, w * 0.7, u * 0.05, ink, { align: 'left', weight: 600, tracking: 160 }),
        // the word sits low in the colour block, just above the white panel
        { ...text(title ?? P().greet, word, mx, H * (cx.land ? 0.24 : 0.36), w * 0.85, H * (cx.land ? 0.3 : 0.28), { color: ink, weight: displayWeight(), family: display(), align: 'left' }), valign: 'bottom' },
        rect(P().card, -b, H - panelH, W + 2 * b, panelH + b, PAPER),
      ]
      if (name) els.push(text(name, tok(name), mx, H - panelH + panelH * 0.18, w, panelH * 0.42, { color: INK, weight: 800, align: 'left' }))
      if (org) els.push(label(org, tok(org), mx, H - panelH + panelH * 0.66, w, panelH * 0.16, SUB, { align: 'left', weight: 500, tracking: 60 }))
      return { background: c.main, elements: els }
    },
    back: (cx) => {
      const { W, b, c, H } = cx
      const bandH = H * (cx.land ? 0.1 : 0.06)
      return scheduleBack(cx, { top: bandH, head: c.mainText, time: c.mainText, deco: [rect(P().band, -b, -b, W + 2 * b, bandH + b, c.main)] })
    },
  },
  {
    // public bodies and official events: a small emblem, the organisation spaced out, fine double rules, a calm name
    id: 'civic',
    cat: 'formal',
    tags: ['공공기관', '관공서', '기관', '공식', '시청', '격식', 'public', 'official', 'government', 'institution'],
    build: (cx) => {
      const { W, H, c, u } = cx
      const name = field(cx, 'name')
      const org = field(cx, 'org')
      const title = field(cx, 'title')
      const mx = W * 0.12
      const w = W - 2 * mx
      const gold = c.accent
      const ey = H * (cx.land ? 0.15 : 0.14)
      const er = u * 0.05
      const rule = (y: number) => [rect(P().line, mx, y, w, 0.45, c.main), rect(P().line, mx, y + 0.9, w, 0.2, gold)]
      const els: El[] = [ring(W / 2, ey + er, er, c.main, 0.45), ring(W / 2, ey + er, er * 0.62, gold, 0.35), circle(P().dot, W / 2, ey + er, er * 0.22, c.main)]
      if (org) els.push(label(org, tok(org), mx, ey + er * 2 + u * 0.04, w, u * 0.05, c.mainText, { weight: 700, tracking: 260 }))
      const ry = ey + er * 2 + u * (cx.land ? 0.13 : 0.13)
      els.push(...rule(ry))
      const ny = ry + H * (cx.land ? 0.1 : 0.09)
      const nh = H * (cx.land ? 0.22 : 0.15)
      if (name) els.push(text(name, tok(name), mx, ny, w, nh, { color: INK, weight: 700, tracking: 40 }))
      if (title) els.push(label(title, tok(title), mx, ny + nh + u * 0.03, w, u * 0.055, SUB, { weight: 500, tracking: 120 }))
      els.push(...rule(H - u * (cx.land ? 0.15 : 0.16)))
      els.push(label(P().event, s.tpl.event, mx, H - u * (cx.land ? 0.125 : 0.13), w, u * 0.04, SUB, { weight: 500, tracking: 200 }))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, c, u } = cx
      const mx = W * 0.12
      return contactBack(cx, { accent: c.mainText, top: u * 0.04, deco: [rect(P().line, mx, u * 0.06, W - 2 * mx, 0.45, c.main), rect(P().line, mx, u * 0.06 + 0.9, W - 2 * mx, 0.2, c.accent)] })
    },
  },
  {
    // weddings and dinners: cream card, a serif name, one fine rule
    id: 'grace',
    cat: 'formal',
    tags: ['결혼식', '웨딩', '좌석', '명조', '우아', 'wedding', 'seat', 'serif', 'elegant'],
    build: (cx) => {
      const { W, H, c, u } = cx
      const mx = W * 0.12
      const w = W - 2 * mx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const fam = serif()
      const nameH = H * (cx.land ? 0.26 : 0.18)
      const nameY = H * (cx.land ? 0.34 : 0.38)
      const els: El[] = [
        rect(P().frame, u * 0.05, u * 0.05, W - u * 0.1, H - u * 0.1, null, { stroke: mix(c.main, PAPER, 0.55), strokeWidth: 0.2 }),
        label(P().greet, s.tpl.welcome, mx, nameY - u * 0.13, w, u * 0.045, c.mainText, { weight: 500, tracking: 320 }),
      ]
      if (name) els.push(text(name, tok(name), mx, nameY, w, nameH, { color: INK, weight: 400, family: fam }))
      els.push(hair((W - u * 0.16) / 2, nameY + nameH + u * 0.05, u * 0.16, c.mainText, 0.2))
      let y = nameY + nameH + u * 0.1
      for (const k of [title, org]) {
        if (!k) continue
        els.push(label(k, tok(k), mx, y, w, u * 0.05, SUB, { weight: 500, tracking: 200 }))
        y += u * 0.075
      }
      return { background: CREAM, elements: els }
    },
    back: (cx) => {
      const { W, H, c, u } = cx
      return scheduleBack(cx, {
        head: c.mainText,
        time: c.mainText,
        background: CREAM,
        family: serif(),
        deco: [rect(P().frame, u * 0.05, u * 0.05, W - u * 0.1, H - u * 0.1, null, { stroke: mix(c.main, PAPER, 0.55), strokeWidth: 0.2 })],
      })
    },
  },
  {
    // almost nothing: a dot, the organisation, the name, one hairline
    id: 'hairline',
    cat: 'basic',
    tags: ['미니멀', '심플', '여백', 'minimal', 'simple', 'clean'],
    build: (cx) => {
      const { W, H, c, u } = cx
      const mx = W * 0.1
      const w = W - 2 * mx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const r = Math.max(1, u * 0.022)
      const top = u * 0.13
      const els: El[] = [circle(P().dot, mx + r, top + r, r, c.main)]
      if (org) els.push(label(org, tok(org), mx + r * 2 + u * 0.03, top - u * 0.004, w - r * 2 - u * 0.03, r * 2 + u * 0.008, INK, { align: 'left', weight: 700, tracking: 100 }))
      const nameY = H * (cx.land ? 0.38 : 0.44)
      const nameH = H * (cx.land ? 0.24 : 0.17)
      if (name) els.push(text(name, tok(name), mx, nameY, w, nameH, { color: INK, weight: 700, align: 'left' }))
      if (title) els.push(label(title, tok(title), mx, nameY + nameH + u * 0.02, w, u * 0.055, SUB, { align: 'left', weight: 500, tracking: 40 }))
      els.push(hair(mx, H - u * 0.15, w))
      els.push(label(P().event, s.tpl.event, mx, H - u * 0.12, w, u * 0.045, SUB, { align: 'left', weight: 500, tracking: 120 }))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, c, u } = cx
      const r = Math.max(1, u * 0.022)
      return contactBack(cx, { accent: c.mainText, deco: [circle(P().dot, W * 0.1 + r, u * 0.08 + r, r, c.main)] })
    },
  },
  {
    // company events: a small mark beside the organisation, the name flush left, a bar at the foot
    id: 'company',
    cat: 'business',
    tags: ['회사', '기업', '워크숍', '온보딩', 'company', 'corporate', 'workshop', 'onboarding'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const mx = W * 0.09
      const w = W - 2 * mx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const m = u * 0.085
      const top = u * 0.12
      const els: El[] = [
        rect(P().dot, mx, top, m, m, c.main, { radius: m * 0.28 }),
        circle(P().dot, mx + m * 0.78, top + m * 0.78, m * 0.3, c.accent),
      ]
      if (org) els.push(text(org, tok(org), mx + m + u * 0.04, top + m * 0.12, w - m - u * 0.04, m * 0.76, { color: INK, weight: 700, align: 'left' }))
      const nameY = H * (cx.land ? 0.42 : 0.44)
      const nameH = H * (cx.land ? 0.24 : 0.17)
      if (name) els.push(text(name, tok(name), mx, nameY, w, nameH, { color: INK, weight: 800, align: 'left' }))
      if (title) els.push(label(title, tok(title), mx, nameY + nameH + u * 0.02, w, u * 0.055, c.mainText, { align: 'left', weight: 600, tracking: 60 }))
      const barH = Math.max(1.6, u * 0.035)
      els.push(rect(P().band, -b, H - barH, W + 2 * b, barH + b, c.main))
      els.push(rect(P().band, -b, H - barH, W * 0.3 + b, barH + b, c.accent))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, H, b, c, u } = cx
      const barH = Math.max(1.6, u * 0.035)
      return contactBack(cx, {
        accent: c.mainText,
        bottom: barH,
        deco: [rect(P().band, -b, H - barH, W + 2 * b, barH + b, c.main), rect(P().band, -b, H - barH, W * 0.3 + b, barH + b, c.accent)],
      })
    },
  },
  {
    // a desk plate: the name as large as it goes, the same on both sides
    id: 'tent',
    cat: 'business',
    tags: ['명패', '탁상', '회의', '간담회', 'desk', 'table', 'meeting', 'plate'],
    build: (cx) => tent(cx),
    back: (cx) => tent(cx),
  },
]

function tent(cx: Ctx): ReturnType<Build> {
  const { W, H, c, u } = cx
  const mx = W * 0.08
  const w = W - 2 * mx
  const name = field(cx, 'name')
  const title = field(cx, 'title')
  const org = field(cx, 'org')
  const nameH = H * 0.34
  const nameY = H * 0.3
  const els: El[] = []
  if (org) els.push(label(org, tok(org), mx, nameY - u * 0.14, w, u * 0.075, c.mainText, { weight: 700, tracking: 140 }))
  if (name) els.push(text(name, tok(name), mx, nameY, w, nameH, { color: INK, weight: 800 }))
  els.push(rect(P().line, (W - u * 0.2) / 2, nameY + nameH + u * 0.06, u * 0.2, Math.max(0.8, u * 0.012), c.main, { radius: 0.4 }))
  if (title) els.push(label(title, tok(title), mx, nameY + nameH + u * 0.12, w, u * 0.075, SUB, { weight: 500, tracking: 60 }))
  return { background: PAPER, elements: els }
}

// the order the designs are offered in: schedule backs and contact backs take turns,
// so both kinds show up near the top
const ORDER = ['hello', 'company', 'summit', 'hairline', 'gallery', 'starter', 'grace', 'civic', 'volunteer', 'profile', 'crew', 'tent', 'sunny', 'pocket', 'team']
export const CLEAN_TEMPLATES: DesignTemplate[] = ORDER.map((id) => CLEAN.find((t) => t.id === id)!)
