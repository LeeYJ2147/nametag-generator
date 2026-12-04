import { s } from '../i18n'
// xlsx is loaded only when a file is opened, to keep the first page load small
const loadXlsx = () => import('xlsx')

export interface RawSheet {
  name: string
  grid: string[][]
}

/** Excel saves Korean CSV as CP949 (EUC-KR). Try UTF-8 first, fall back to EUC-KR. */
export function decodeText(bytes: Uint8Array): string {
  let start = 0
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(start))
  } catch {
    return new TextDecoder('euc-kr').decode(bytes)
  }
}

const clean = (grid: unknown[][]): string[][] =>
  grid.map((r) => (r ?? []).map((v) => (v === null || v === undefined ? '' : String(v).trim())))

export async function readSheetFile(file: File): Promise<RawSheet[]> {
  const XLSX = await loadXlsx()
  const bytes = new Uint8Array(await file.arrayBuffer())
  const isText = /\.(csv|tsv|txt)$/i.test(file.name)
  const wb = isText
    ? XLSX.read(decodeText(bytes), { type: 'string', raw: true, FS: /\.tsv$/i.test(file.name) ? '\t' : undefined })
    : XLSX.read(bytes, { type: 'array', cellDates: true })
  return wb.SheetNames.map((name) => ({
    name,
    grid: clean(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: false, defval: '', blankrows: false })),
  }))
}

/** text copied from Excel or Google Sheets arrives tab-separated */
export async function parsePasted(text: string): Promise<string[][]> {
  const XLSX = await loadXlsx()
  const wb = XLSX.read(text.replace(/\r\n/g, '\n'), { type: 'string', raw: true, FS: text.includes('\t') ? '\t' : ',' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return clean(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: false }))
}

/** first row that looks like a header: the first one with at least two filled cells */
export function guessHeaderRow(grid: string[][]): number {
  const i = grid.findIndex((r) => r.filter((c) => c !== '').length >= 2)
  return i < 0 ? 0 : i
}

export function toTable(grid: string[][], headerRow: number) {
  const header = grid[headerRow] ?? []
  const width = Math.max(header.length, ...grid.slice(headerRow + 1).map((r) => r.length))
  const seen = new Map<string, number>()
  const columns: string[] = []
  for (let i = 0; i < width; i++) {
    let name = (header[i] ?? '').replace(/[{}]/g, '').trim() || s.defaults.column(i + 1)
    const n = seen.get(name) ?? 0
    seen.set(name, n + 1)
    if (n) name = `${name}_${n + 1}`
    columns.push(name)
  }
  const rows = grid
    .slice(headerRow + 1)
    .filter((r) => r.some((c) => c !== ''))
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ''])))
  // drop trailing columns that are entirely empty and unnamed
  const keep = columns.filter((c, i) => !(c === s.defaults.column(i + 1) && rows.every((r) => !r[c])))
  return { columns: keep, rows: rows.map((r) => Object.fromEntries(keep.map((c) => [c, r[c]]))) }
}
