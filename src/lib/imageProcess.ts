// Brightness / contrast / saturation / blur, computed in image space so the
// result looks the same at any zoom level and in the PDF.
import { canvasRGBA } from 'stackblur-canvas'
import type { Adjust } from '../model/types'

export const isNeutral = (a: Adjust) => !a.brightness && !a.contrast && !a.saturation && !a.blur

const cache = new Map<string, HTMLCanvasElement>()
const MAX_CACHE = 24

export type Quality = 'proxy' | 'full'

/** returns a processed copy, or the source itself when nothing changes */
export function processed(id: string, img: HTMLImageElement, adj: Adjust, quality: Quality): CanvasImageSource {
  const maxSide = quality === 'proxy' ? 1200 : 4000
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  if (isNeutral(adj) && (quality === 'full' || scale === 1)) return img
  const key = `${id}|${quality}|${adj.brightness}|${adj.contrast}|${adj.saturation}|${adj.blur}`
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  if (adj.brightness || adj.contrast || adj.saturation) {
    const data = ctx.getImageData(0, 0, w, h)
    applyColor(data.data, adj)
    ctx.putImageData(data, 0, 0)
  }
  if (adj.blur > 0) {
    // 100 = 4% of the long side
    const radius = Math.max(1, Math.round((adj.blur / 100) * 0.04 * Math.max(w, h)))
    canvasRGBA(c, 0, 0, w, h, Math.min(radius, 254))
  }
  cache.set(key, c)
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!)
  return c
}

export function applyColor(px: Uint8ClampedArray, adj: Adjust) {
  const b = adj.brightness * 1.5
  const c = adj.contrast * 2.55
  const cf = (259 * (c + 255)) / (255 * (259 - c))
  const s = 1 + adj.saturation / 100
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i] + b
    let g = px[i + 1] + b
    let bl = px[i + 2] + b
    r = cf * (r - 128) + 128
    g = cf * (g - 128) + 128
    bl = cf * (bl - 128) + 128
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl
    px[i] = l + (r - l) * s
    px[i + 1] = l + (g - l) * s
    px[i + 2] = l + (bl - l) * s
  }
}
