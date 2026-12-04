import { advanceEm, type LoadedFont } from './fonts'
import type { TextEl } from '../model/types'

export const PT_TO_MM = 25.4 / 72

export interface LaidLine {
  text: string
  /** left of the line, relative to the box */
  x: number
  /** baseline, relative to the box top */
  baseline: number
  width: number
}

export interface TextLayout {
  sizePt: number
  sizeMm: number
  trackingMm: number
  lines: LaidLine[]
  /** text did not fit even at the minimum size */
  overflow: boolean
  /** font size was reduced to fit */
  shrunk: boolean
}

type Box = Pick<TextEl, 'w' | 'h' | 'align' | 'valign' | 'tracking' | 'lineHeight' | 'wrap' | 'maxLines' | 'autoShrink' | 'minFontSize' | 'fontSize'>

const EPS = 0.01

function lineWidth(font: LoadedFont, s: string, size: number, tracking: number) {
  const n = [...s].length
  return advanceEm(font, s) * size + Math.max(0, n - 1) * tracking
}

function breakChars(font: LoadedFont, word: string, size: number, tr: number, maxW: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const ch of word) {
    const next = cur + ch
    if (cur && lineWidth(font, next, size, tr) > maxW + EPS) {
      out.push(cur)
      cur = ch
    } else cur = next
  }
  if (cur) out.push(cur)
  return out
}

export function wrapParagraph(font: LoadedFont, para: string, mode: TextEl['wrap'], size: number, tr: number, maxW: number): string[] {
  if (mode === 'none' || para === '') return [para]
  if (mode === 'char') return breakChars(font, para, size, tr, maxW)
  const words = para.split(/(\s+)/).filter((w) => w !== '')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur + w
    if (!cur.trim() || lineWidth(font, next.trimEnd(), size, tr) <= maxW + EPS) {
      cur = cur.trim() ? next : w.trimStart()
      continue
    }
    lines.push(cur.trimEnd())
    if (/^\s+$/.test(w)) {
      cur = ''
      continue
    }
    cur = w
    if (lineWidth(font, cur, size, tr) > maxW + EPS) {
      const parts = breakChars(font, cur, size, tr, maxW)
      lines.push(...parts.slice(0, -1))
      cur = parts[parts.length - 1]
    }
  }
  if (cur.trim() || !lines.length) lines.push(cur.trimEnd())
  return lines
}

function attempt(font: LoadedFont, text: string, box: Box, sizePt: number) {
  const size = sizePt * PT_TO_MM
  const tr = (box.tracking / 1000) * size
  const lines = text.split('\n').flatMap((p) => wrapParagraph(font, p, box.wrap, size, tr, box.w))
  const widths = lines.map((l) => lineWidth(font, l, size, tr))
  const lh = box.lineHeight * size
  const blockH = (lines.length - 1) * lh + (font.ascent + font.descent) * size
  const fits =
    widths.every((w) => w <= box.w + EPS) && blockH <= box.h + EPS && (box.maxLines <= 0 || lines.length <= box.maxLines)
  return { size, tr, lines, widths, lh, blockH, fits }
}

export function layoutText(font: LoadedFont, text: string, box: Box): TextLayout {
  let sizePt = box.fontSize
  let a = attempt(font, text, box, sizePt)
  const min = Math.min(box.minFontSize, box.fontSize)
  if (!a.fits && box.autoShrink) {
    // binary search on a 0.25 pt grid for the largest size that fits
    let lo = Math.round(min * 4)
    let hi = Math.round(box.fontSize * 4) - 1
    let best: typeof a | null = null
    let bestPt = min
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const t = attempt(font, text, box, mid / 4)
      if (t.fits) {
        best = t
        bestPt = mid / 4
        lo = mid + 1
      } else hi = mid - 1
    }
    if (best) {
      a = best
      sizePt = bestPt
    } else {
      sizePt = min
      a = attempt(font, text, box, min)
    }
  }
  let lines = a.lines
  let widths = a.widths
  if (box.maxLines > 0 && lines.length > box.maxLines) {
    lines = lines.slice(0, box.maxLines)
    widths = widths.slice(0, box.maxLines)
  }
  const blockH = (lines.length - 1) * a.lh + (font.ascent + font.descent) * a.size
  const top = box.valign === 'top' ? 0 : box.valign === 'bottom' ? box.h - blockH : (box.h - blockH) / 2
  const laid = lines.map((t, i) => {
    const w = widths[i]
    const x = box.align === 'left' ? 0 : box.align === 'right' ? box.w - w : (box.w - w) / 2
    return { text: t, x, baseline: top + font.ascent * a.size + i * a.lh, width: w }
  })
  return { sizePt, sizeMm: a.size, trackingMm: a.tr, lines: laid, overflow: !a.fits, shrunk: sizePt < box.fontSize }
}
