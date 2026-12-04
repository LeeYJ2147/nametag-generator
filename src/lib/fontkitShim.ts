// @pdf-lib/fontkit ships a default export at runtime but types it as named exports.
import fontkitDefault from '@pdf-lib/fontkit'
import type { Font } from '@pdf-lib/fontkit'

type Fontkit = { create(buf: Uint8Array): Font }
const fk = fontkitDefault as unknown as Fontkit

interface TTFGlyphProto {
  _getCBox(this: GlyphThis, internal?: boolean): unknown
  _parseGlyphCoord?: unknown
}
interface GlyphThis {
  id: number
  _font: { loca?: { offsets: number[] }; bbox: { constructor: new (a: number, b: number, c: number, d: number) => unknown } }
}

let patched = false

/**
 * fontkit reads a glyph's outline header to get its box even when the glyph is
 * empty (a space). In many Korean fonts (Nanum Myeongjo, Nanum Gothic, Do Hyeon,
 * Nanum Pen Script) the space is the last glyph and the outline table ends the
 * file, so that read runs past the end and every text with a space fails to
 * measure, on screen and in the PDF. An empty glyph has an empty box, so give it one.
 */
function patchEmptyGlyphs(font: Font) {
  if (patched) return
  const glyph = (font as unknown as { getGlyph(id: number): object }).getGlyph(0)
  const proto = Object.getPrototypeOf(glyph) as TTFGlyphProto
  // only TrueType glyphs read the outline table this way (CFF fonts are fine)
  if (!proto || typeof proto._getCBox !== 'function' || typeof proto._parseGlyphCoord !== 'function') return
  const original = proto._getCBox
  proto._getCBox = function (this: GlyphThis, internal?: boolean) {
    const offsets = this._font.loca?.offsets
    if (offsets && offsets[this.id] === offsets[this.id + 1]) {
      const BBox = this._font.bbox.constructor
      return Object.freeze(new BBox(0, 0, 0, 0))
    }
    return original.call(this, internal)
  }
  patched = true
}

export const createFont = (buf: Uint8Array): Font => {
  const font = fk.create(buf)
  patchEmptyGlyphs(font)
  return font
}
/** handed to pdf-lib, so fonts it opens for the PDF get the same fix */
export const fontkitInstance: Fontkit = Object.assign(Object.create(fontkitDefault as object) as Fontkit, { create: createFont })
export type { Font }
