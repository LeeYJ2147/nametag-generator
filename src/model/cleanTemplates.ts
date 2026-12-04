import { lang, s } from '../i18n'
import type { El } from './types'
import { circle, INK, mix, PAPER, rect, serif, SUB, text, tok, type Build, type Ctx, type DesignTemplate } from './designTemplates'

// Quiet, printed-stationery designs: a white card, lots of air, one band or rule
// in the brand colour, the name large, small letter-spaced lines for the rest.
// Their backs carry the day's schedule (rows of time + item, each its own text
// box so it is easy to change) and the person's name again, since tags on a
// lanyard turn around.

const RULE = '#dfe3e8'
const CREAM = '#faf7f1'
const P = () => s.tpl.part

/** a short letter-spaced label; Korean, Japanese and Chinese get less spacing, wide gaps break their words apart */
function label(name: string, content: string, x: number, y: number, w: number, h: number, color: string, o: { align?: 'left' | 'center' | 'right'; weight?: number; tracking?: number; family?: string; latin?: boolean } = {}): El {
  const tr = o.tracking ?? 140
  const cjk = !o.latin && /^(ko|ja|zh)/.test(lang)
  return text(name, content, x, y, w, h, { color, weight: o.weight ?? 600, tracking: cjk ? Math.round(tr * 0.35) : tr, align: o.align, family: o.family })
}
const hair = (x: number, y: number, w: number, color = RULE, t = 0.25) => rect(P().line, x, y, w, t, color)

/** a column's text, or nothing when that column is not used */
const field = (cx: Ctx, k: 'name' | 'org' | 'title') => cx.f[k]

/**
 * The schedule: a small heading, a rule, then one row per item.
 * Rows are spaced evenly in the box but never taller than a comfortable line.
 */
function schedule(cx: Ctx, x: number, y: number, w: number, h: number, o: { head: string; time: string; family?: string }): El[] {
  const rows = s.tpl.programRows
  const headH = Math.min(cx.u * 0.06, h * 0.12)
  const out: El[] = [label(P().program, s.tpl.programTitle, x, y, w, headH, o.head, { align: 'left', tracking: 160 }), hair(x, y + headH + cx.u * 0.02, w)]
  const top = y + headH + cx.u * 0.045
  const rowH = Math.min((y + h - top) / rows.length, cx.u * 0.11)
  const tw = Math.max(w * 0.24, 9)
  rows.forEach(([time, item], i) => {
    const ry = top + i * rowH + rowH * 0.18
    out.push(text(`${P().time} ${i + 1}`, time, x, ry, tw, rowH * 0.64, { color: o.time, weight: 700, align: 'left' }))
    out.push(text(`${P().program} ${i + 1}`, item, x + tw, ry, w - tw, rowH * 0.64, { color: INK, weight: 500, align: 'left', family: o.family }))
  })
  return out
}

/**
 * Back face shared by the clean designs: event name and date at the top,
 * the schedule, the person's name at the foot.
 * `top` leaves room for the front's band, which the back repeats.
 */
function scheduleBack(cx: Ctx, o: { top?: number; head: string; time: string; background?: string; family?: string; deco?: El[] }): ReturnType<Build> {
  const { W, H, u } = cx
  const name = field(cx, 'name')
  const els: El[] = [...(o.deco ?? [])]
  const top = o.top ?? 0
  if (cx.land) {
    // event and name on the left, schedule on the right
    const mx = W * 0.07
    const lw = W * 0.36
    const y0 = top + H * 0.12
    els.push(text(P().event, s.tpl.event, mx, y0, lw, H * 0.14, { color: INK, weight: 800, align: 'left', lines: 2, family: o.family }))
    els.push(label(P().eventSub, s.tpl.eventSub, mx, y0 + H * 0.15, lw, H * 0.06, SUB, { align: 'left', weight: 500, tracking: 20 }))
    if (name) {
      els.push(hair(mx, H * 0.72, lw * 0.5))
      els.push(text(name, tok(name), mx, H * 0.75, lw, H * 0.11, { color: INK, weight: 700, align: 'left', family: o.family }))
    }
    const sx = mx + lw + W * 0.06
    els.push(...schedule(cx, sx, y0, W - sx - mx, H - y0 - H * 0.1, o))
    return { background: o.background ?? PAPER, elements: els }
  }
  const mx = W * 0.1
  const w = W - 2 * mx
  const y0 = top + u * 0.1
  els.push(text(P().event, s.tpl.event, mx, y0, w, u * 0.1, { color: INK, weight: 800, align: 'left', family: o.family }))
  els.push(label(P().eventSub, s.tpl.eventSub, mx, y0 + u * 0.11, w, u * 0.05, SUB, { align: 'left', weight: 500, tracking: 20 }))
  const sy = y0 + u * 0.22
  const foot = name ? u * 0.2 : u * 0.08
  els.push(...schedule(cx, mx, sy, w, H - sy - foot, o))
  if (name) {
    els.push(hair(mx, H - u * 0.17, w))
    els.push(text(name, tok(name), mx, H - u * 0.145, w, u * 0.08, { color: INK, weight: 700, align: 'left', family: o.family }))
  }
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
    // staff and volunteers: the role large in a colour block, the name under it
    id: 'crew',
    cat: 'club',
    tags: ['스태프', '봉사', '진행요원', '크루', 'staff', 'crew', 'volunteer'],
    build: (cx) => {
      const { W, H, b, c, u } = cx
      const name = field(cx, 'name')
      const title = field(cx, 'title')
      const org = field(cx, 'org')
      const role = title ? tok(title) : s.tpl.crew
      const roleName = title ?? P().greet
      const els: El[] = []
      if (cx.land) {
        const bw = W * 0.42
        const m = u * 0.09
        els.push(rect(P().band, -b, -b, bw + b, H + 2 * b, c.main))
        els.push(label(P().event, s.tpl.event, m, m, bw - 2 * m, u * 0.06, c.onMain, { align: 'left', weight: 600, tracking: 120 }))
        els.push(text(roleName, role, m, H * 0.5, bw - 2 * m, H * 0.3, { color: c.onMain, weight: 900, align: 'left' }))
        els.push(circle(P().dot, bw - m, H - m, u * 0.035, c.accent))
        const tx = bw + u * 0.1
        if (name) els.push(text(name, tok(name), tx, H * 0.34, W - tx - m, H * 0.22, { color: INK, weight: 800, align: 'left' }))
        if (org) els.push(label(org, tok(org), tx, H * 0.6, W - tx - m, u * 0.06, SUB, { align: 'left', weight: 500, tracking: 60 }))
        return { background: PAPER, elements: els }
      }
      const bh = H * 0.5
      const mx = W * 0.1
      const w = W - 2 * mx
      els.push(rect(P().band, -b, -b, W + 2 * b, bh + b, c.main))
      els.push(label(P().event, s.tpl.event, mx, u * 0.1, w, u * 0.06, c.onMain, { align: 'left', weight: 600, tracking: 120 }))
      els.push(text(roleName, role, mx, bh * 0.55, w, bh * 0.32, { color: c.onMain, weight: 900, align: 'left' }))
      els.push(circle(P().dot, W - mx, u * 0.13, u * 0.035, c.accent))
      if (name) els.push(text(name, tok(name), mx, bh + (H - bh) * 0.22, w, (H - bh) * 0.28, { color: INK, weight: 800, align: 'left' }))
      if (org) els.push(label(org, tok(org), mx, bh + (H - bh) * 0.56, w, u * 0.06, SUB, { align: 'left', weight: 500, tracking: 60 }))
      return { background: PAPER, elements: els }
    },
    back: (cx) => {
      const { W, H, b, c } = cx
      const bandH = H * (cx.land ? 0.1 : 0.06)
      return scheduleBack(cx, { top: bandH, head: c.mainText, time: c.mainText, deco: [rect(P().band, -b, -b, W + 2 * b, bandH + b, c.main)] })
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
      const { c } = cx
      return scheduleBack(cx, { head: c.mainText, time: c.mainText })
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
      return scheduleBack(cx, {
        head: c.mainText,
        time: c.mainText,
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

export const CLEAN_TEMPLATES: DesignTemplate[] = CLEAN
