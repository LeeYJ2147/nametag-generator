import qrcode from 'qrcode-generator'

qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s))

const cache = new Map<string, boolean[][] | null>()

/** module matrix for the text, or null when it is too long for a QR code */
export function qrMatrix(text: string): boolean[][] | null {
  if (cache.has(text)) return cache.get(text)!
  let out: boolean[][] | null = null
  try {
    const q = qrcode(0, 'M')
    q.addData(text || ' ')
    q.make()
    const n = q.getModuleCount()
    out = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)))
  } catch {
    out = null
  }
  if (cache.size > 2000) cache.clear()
  cache.set(text, out)
  return out
}

/** horizontal runs of dark modules, for compact drawing: [row, startCol, length] */
export function qrRuns(m: boolean[][]): [number, number, number][] {
  const runs: [number, number, number][] = []
  m.forEach((row, r) => {
    let start = -1
    row.forEach((dark, c) => {
      if (dark && start < 0) start = c
      if ((!dark || c === row.length - 1) && start >= 0) {
        const end = dark ? c + 1 : c
        runs.push([r, start, end - start])
        start = -1
      }
    })
  })
  return runs
}
