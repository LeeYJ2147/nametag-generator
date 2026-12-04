import { s } from '../i18n'
import { defaultFamily } from '../lib/fonts'
import type { Adjust, El, ElType, Face, Project, SheetSpec, TagSpec, TextEl } from './types'

export const uid = () => Math.random().toString(36).slice(2, 10)

export const defaultAdjust = (): Adjust => ({ brightness: 0, contrast: 0, saturation: 0, blur: 0 })

export const defaultSpec = (): TagSpec => ({
  width: 90,
  height: 60,
  bleed: 2,
  connection: 'single',
  flipStyle: 'side',
  backFlip: false,
})

export const defaultSheet = (): SheetSpec => ({
  paperId: 'a4',
  paperW: 210,
  paperH: 297,
  landscape: false,
  margin: { top: 10, right: 10, bottom: 10, left: 10 },
  gapX: 0,
  gapY: 0,
  mode: 'size',
  rotateCells: false,
  cols: 2,
  rows: 4,
  cells: [],
  cutMarks: 'corners',
  foldMarks: true,
  offsetX: 0,
  offsetY: 0,
  backOffsetX: 0,
  backOffsetY: 0,
  dpi: 300,
  guidePage: false,
})

export const newFace = (name: string): Face => ({ id: uid(), name, background: '#ffffff', elements: [] })

export function newProject(): Project {
  return {
    version: 1,
    name: s.defaults.project,
    data: { sourceName: null, columns: [], rows: [], photoColumn: null, photos: {} },
    spec: defaultSpec(),
    faces: [newFace(s.defaults.front)],
    sheet: defaultSheet(),
    output: { sortBy: null, sortDesc: false, excluded: [], blanks: 0 },
    assets: {},
    customFonts: [],
    progress: 0,
  }
}

const base = (type: ElType, name: string, x: number, y: number, w: number, h: number) => ({
  id: uid(),
  type,
  name,
  x,
  y,
  w,
  h,
  rotation: 0,
  opacity: 1,
  locked: false,
  hidden: false,
  condition: null,
})

export function newText(tagW: number, tagH: number, text = s.defaults.text, y?: number): TextEl {
  const w = Math.round(tagW * 0.8)
  const h = Math.round(tagH * 0.2)
  return {
    ...base('text', s.defaults.text, (tagW - w) / 2, y ?? (tagH - h) / 2, w, h),
    type: 'text',
    text,
    fontFamily: defaultFamily(),
    fontWeight: 700,
    fontSize: 20,
    color: '#111111',
    align: 'center',
    valign: 'middle',
    tracking: 0,
    lineHeight: 1.2,
    wrap: 'none',
    maxLines: 1,
    autoShrink: true,
    minFontSize: 6,
  }
}

export function newElement(type: ElType, tagW: number, tagH: number): El {
  switch (type) {
    case 'text':
      return newText(tagW, tagH)
    case 'shape': {
      const w = Math.round(tagW * 0.6)
      const h = Math.round(tagH * 0.3)
      return {
        ...base('shape', s.defaults.shape, (tagW - w) / 2, (tagH - h) / 2, w, h),
        type: 'shape',
        shape: 'rect',
        fill: '#e5e7eb',
        radius: 3,
        stroke: null,
        strokeWidth: 0.3,
      }
    }
    case 'image':
      return {
        ...base('image', s.defaults.image, 0, 0, tagW, tagH),
        type: 'image',
        assetId: null,
        radius: 0,
        fit: 'cover',
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        adjust: defaultAdjust(),
      }
    case 'photo': {
      const h = Math.round(tagH * 0.6)
      const w = Math.round(h * 0.75)
      return { ...base('photo', s.defaults.photo, 4, (tagH - h) / 2, w, h), type: 'photo', radius: 1, fit: 'cover' }
    }
    case 'qr': {
      const q = Math.round(Math.min(tagW, tagH) * 0.35)
      return {
        ...base('qr', s.defaults.qr, tagW - q - 4, tagH - q - 4, q, q),
        type: 'qr',
        text: '',
        color: '#000000',
        background: '#ffffff',
      }
    }
  }
}
