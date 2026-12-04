import { s } from '../i18n'
// What gets printed, and checks before printing. Kept apart from the PDF code
// so screens can use it without loading pdf-lib.
import type { Project, Row } from '../model/types'
import { loadFont } from './fonts'
import { faceCount } from './imposition'
import { qrMatrix } from './qr'
import { collectNeeds, isVisible, photoAssetId, textFor } from './render'
import { fillTemplate } from './template'

export interface Warning {
  /** index into the rows checked, or -1 when every tag has the problem */
  row: number
  kind: 'overflow' | 'shrunk' | 'photo' | 'qr' | 'qrEmpty' | 'glyph'
  element: string
  detail?: string
  /** where the element lives, for jumping to it */
  at?: { face: number; id: string }
}

/** indexes of every name-list row, in print order (sorted and/or reversed) */
export function printOrder(p: Project): number[] {
  let order = p.data.rows.map((_, i) => i)
  const key = p.output.sortBy
  if (key) {
    const coll = new Intl.Collator('ko', { numeric: true })
    order.sort((a, b) => coll.compare(p.data.rows[a][key] ?? '', p.data.rows[b][key] ?? ''))
  }
  if (p.output.sortDesc) order = order.reverse()
  return order
}

/** rows to print, in print order, with their index in the name list (null = blank tag) */
export function outputEntries(p: Project): { row: Row; src: number | null }[] {
  const excluded = new Set(p.output.excluded)
  const list = printOrder(p)
    .filter((i) => !excluded.has(i))
    .map((i) => ({ row: p.data.rows[i], src: i as number | null }))
  const blanks = Array.from({ length: Math.max(0, p.output.blanks) }, () => ({ row: {} as Row, src: null }))
  return [...list, ...blanks]
}

export const rowsForOutput = (p: Project): Row[] => outputEntries(p).map((e) => e.row)

/** Problems to show before printing: text that does not fit, missing photos, ... */
export async function checkRows(p: Project, rows: Row[]): Promise<Warning[]> {
  const faces = p.faces.slice(0, faceCount(p.spec))
  const needs = collectNeeds(faces, p, rows)
  await Promise.all(needs.fonts.map((f) => loadFont(f.family, f.weight, p.customFonts)))
  const out: Warning[] = []
  // a QR with no text at all is one design problem, not one per person
  faces.forEach((face, fi) => {
    for (const el of face.elements)
      if (el.type === 'qr' && !el.text.trim() && rows.some((r) => Object.keys(r).length && isVisible(el, r)))
        out.push({ row: -1, kind: 'qrEmpty', element: el.name, at: { face: fi, id: el.id } })
  })
  rows.forEach((row, ri) => {
    for (const face of faces)
      for (const el of face.elements) {
        if (!isVisible(el, row)) continue
        if (el.type === 'text') {
          const t = textFor(el, { project: p, row })
          if (!t) continue
          if (t.layout.overflow) out.push({ row: ri, kind: 'overflow', element: el.name, detail: t.content })
          else if (t.layout.shrunk && t.layout.sizePt < el.fontSize * 0.7)
            out.push({ row: ri, kind: 'shrunk', element: el.name, detail: `${t.content} (${t.layout.sizePt}pt)` })
          const missing = [...t.content].filter((ch) => !/\s/.test(ch) && !t.font.fk.hasGlyphForCodePoint(ch.codePointAt(0)!))
          if (missing.length) out.push({ row: ri, kind: 'glyph', element: el.name, detail: [...new Set(missing)].join(' ') })
        } else if (el.type === 'photo' && Object.keys(row).length) {
          if (!photoAssetId({ project: p, row })) out.push({ row: ri, kind: 'photo', element: el.name, detail: p.data.photoColumn ? row[p.data.photoColumn] : '' })
        } else if (el.type === 'qr') {
          if (!el.text.trim()) continue // reported once above
          const q = fillTemplate(el.text, row)
          if (!q.trim()) {
            if (Object.keys(row).length) out.push({ row: ri, kind: 'qrEmpty', element: el.name })
          } else if (!qrMatrix(q)) out.push({ row: ri, kind: 'qr', element: el.name })
        }
      }
  })
  return out
}

export function guideSteps(p: Project): string[] {
  const c = p.spec.connection
  const steps = [s.pdf.stepScale]
  if (c === 'duplex-long' || c === 'duplex-short') steps.push(s.pdf.stepDuplex(c === 'duplex-long'))
  steps.push(s.pdf.stepCut)
  if (c === 'fold-long' || c === 'fold-short') steps.push(s.pdf.stepFold)
  steps.push(s.pdf.stepInsert)
  return steps
}

