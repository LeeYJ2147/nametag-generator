import type { Asset } from '../model/types'
import { uid } from '../model/defaults'

const decoded = new Map<string, HTMLImageElement>()
const pending = new Map<string, Promise<HTMLImageElement | null>>()
const listeners = new Set<() => void>()
let version = 0
export const subscribeImages = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const imagesVersion = () => version

export function getImage(id: string | null | undefined): HTMLImageElement | null {
  return id ? (decoded.get(id) ?? null) : null
}

export function decodeAsset(a: Asset): Promise<HTMLImageElement | null> {
  const have = decoded.get(a.id)
  if (have) return Promise.resolve(have)
  const p = pending.get(a.id)
  if (p) return p
  const job = (async () => {
    try {
      const img = new Image()
      img.src = a.dataUrl
      await img.decode()
      decoded.set(a.id, img)
      version++
      listeners.forEach((l) => l())
      return img
    } catch {
      return null
    } finally {
      pending.delete(a.id)
    }
  })()
  pending.set(a.id, job)
  return job
}

export async function decodeAll(assets: Record<string, Asset>, ids?: Iterable<string>) {
  const list = ids ? [...ids].map((i) => assets[i]).filter(Boolean) : Object.values(assets)
  await Promise.all(list.map(decodeAsset))
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
}

/** Load an image file, shrinking it so the project file stays small. */
export async function importImageFile(file: File, maxSide = 2400): Promise<Asset> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * s))
    const h = Math.max(1, Math.round(img.naturalHeight * s))
    const keepAlpha = /png|webp|gif|svg/.test(file.type)
    let dataUrl: string
    if (s === 1 && /jpeg|png/.test(file.type) && file.size < 3_000_000) {
      dataUrl = await readAsDataUrl(file)
    } else {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')!
      if (!keepAlpha) {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, w, h)
      }
      ctx.drawImage(img, 0, 0, w, h)
      dataUrl = keepAlpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92)
    }
    const mime = dataUrl.slice(5, dataUrl.indexOf(';'))
    return { id: uid(), name: file.name, mime, dataUrl, width: w, height: h }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const fileToDataUrl = readAsDataUrl
