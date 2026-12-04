// Font registry. The same font file is used for the on-screen canvas (FontFace)
// and for the PDF (embedded subset), so the preview and the print match.
import { createFont, type Font } from './fontkitShim'
import offlineFonts from '@offline-fonts'
import type { CustomFont } from '../model/types'
import { lang, s } from '../i18n'

export interface FamilyDef {
  family: string
  label: string
  weights: number[]
  custom?: boolean
}

export const BUILTIN_FAMILIES: FamilyDef[] = [
  { family: 'Pretendard', get label() { return s.fonts.Pretendard }, weights: [300, 400, 500, 600, 700, 800, 900] },
  { family: 'NotoSansKR', get label() { return s.fonts.NotoSansKR }, weights: [400, 700, 900] },
  { family: 'NanumGothic', get label() { return s.fonts.NanumGothic }, weights: [400, 700, 800] },
  { family: 'NanumMyeongjo', get label() { return s.fonts.NanumMyeongjo }, weights: [400, 700, 800] },
  { family: 'GowunDodum', get label() { return s.fonts.GowunDodum }, weights: [400] },
  { family: 'BlackHanSans', get label() { return s.fonts.BlackHanSans }, weights: [400] },
  { family: 'DoHyeon', get label() { return s.fonts.DoHyeon }, weights: [400] },
  { family: 'NanumPenScript', get label() { return s.fonts.NanumPenScript }, weights: [400] },
]

/** the built-in font that draws this language best: Japanese and Chinese need Noto Sans KR (it has kana and Han characters) */
export const defaultFamily = () => (!__OFFLINE__ && /^(ja|zh)/.test(lang) ? 'NotoSansKR' : 'Pretendard')

export const WEIGHT_LABELS: Record<number, string> = s.weights

export function availableFamilies(custom: CustomFont[]): FamilyDef[] {
  const builtins = __OFFLINE__
    ? BUILTIN_FAMILIES.filter((f) => f.family === 'Pretendard').map((f) => ({ ...f, weights: [400, 700] }))
    : BUILTIN_FAMILIES
  const byFamily = new Map<string, FamilyDef>()
  for (const c of custom) {
    const f = byFamily.get(c.family) ?? { family: c.family, label: c.family, weights: [], custom: true }
    if (!f.weights.includes(c.weight)) f.weights.push(c.weight)
    f.weights.sort((a, b) => a - b)
    byFamily.set(c.family, f)
  }
  return [...builtins, ...byFamily.values()]
}

export function nearestWeight(def: FamilyDef | undefined, weight: number): number {
  if (!def || !def.weights.length) return 400
  return def.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), def.weights[0])
}

export interface LoadedFont {
  key: string
  cssName: string
  fk: Font
  bytes: Uint8Array
  /** em-relative metrics used for line placement */
  ascent: number
  descent: number
}

const loaded = new Map<string, LoadedFont>()
const pending = new Map<string, Promise<LoadedFont | null>>()
const listeners = new Set<() => void>()
let version = 0

export const subscribeFonts = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const fontsVersion = () => version

function resolve(family: string, weight: number, custom: CustomFont[]) {
  const def = availableFamilies(custom).find((f) => f.family === family) ?? availableFamilies(custom)[0]
  const w = nearestWeight(def, weight)
  return { def, w, key: `${def.family}-${w}` }
}

export function getFont(family: string, weight: number, custom: CustomFont[]): LoadedFont | null {
  return loaded.get(resolve(family, weight, custom).key) ?? null
}

export function loadFont(family: string, weight: number, custom: CustomFont[]): Promise<LoadedFont | null> {
  const { def, w, key } = resolve(family, weight, custom)
  const have = loaded.get(key)
  if (have) return Promise.resolve(have)
  const p = pending.get(key)
  if (p) return p
  const job = (async () => {
    try {
      let url: string
      if (def.custom) {
        const c = custom.find((f) => f.family === def.family && f.weight === w)
        if (!c) return null
        url = c.dataUrl
      } else {
        url = offlineFonts[key] ?? `./fonts/${key}.ttf`
      }
      const buf = new Uint8Array(await (await fetch(url)).arrayBuffer())
      const fk = createFont(buf)
      const cssName = `nt-${key.replace(/[^a-zA-Z0-9-]/g, '_')}-${Math.random().toString(36).slice(2, 6)}`
      const face = new FontFace(cssName, buf.slice().buffer)
      await face.load()
      document.fonts.add(face)
      const os2 = (fk as unknown as { 'OS/2'?: { typoAscender?: number; typoDescender?: number } })['OS/2']
      const upm = fk.unitsPerEm
      const asc = os2?.typoAscender && os2.typoAscender > 0 ? os2.typoAscender : fk.ascent
      const desc = os2?.typoDescender && os2.typoDescender < 0 ? os2.typoDescender : fk.descent
      const lf: LoadedFont = { key, cssName, fk, bytes: buf, ascent: asc / upm, descent: -desc / upm }
      loaded.set(key, lf)
      version++
      listeners.forEach((l) => l())
      return lf
    } catch (e) {
      console.error('font load failed', key, e)
      return null
    } finally {
      pending.delete(key)
    }
  })()
  pending.set(key, job)
  return job
}

/** forget a custom font (after it is removed or replaced) */
export function dropFont(family: string) {
  for (const k of [...loaded.keys()]) if (k.startsWith(family + '-')) loaded.delete(k)
}

// ---- measurement -------------------------------------------------------

const advCache = new WeakMap<LoadedFont, Map<string, number>>()

/** advance width in em units (1 = font size), kerning included */
export function advanceEm(font: LoadedFont, text: string): number {
  let m = advCache.get(font)
  if (!m) advCache.set(font, (m = new Map()))
  const hit = m.get(text)
  if (hit !== undefined) return hit
  let units = 0
  try {
    const run = font.fk.layout(text)
    for (const p of run.positions) units += p.xAdvance
  } catch {
    units = text.length * font.fk.unitsPerEm * 0.5
  }
  const em = units / font.fk.unitsPerEm
  if (m.size > 20000) m.clear()
  m.set(text, em)
  return em
}

/** characters the font cannot draw (shown as empty boxes) */
export function missingGlyphs(font: LoadedFont, text: string): string[] {
  const out = new Set<string>()
  for (const ch of text) {
    if (/\s/.test(ch)) continue
    if (!font.fk.hasGlyphForCodePoint(ch.codePointAt(0)!)) out.add(ch)
  }
  return [...out]
}
