// @pdf-lib/fontkit ships a default export at runtime but types it as named exports.
import fontkitDefault from '@pdf-lib/fontkit'
import type { Font } from '@pdf-lib/fontkit'

const fk = fontkitDefault as unknown as { create(buf: Uint8Array): Font }
export const createFont = (buf: Uint8Array): Font => fk.create(buf)
export const fontkitInstance = fontkitDefault
export type { Font }
