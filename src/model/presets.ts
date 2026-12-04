import { s } from '../i18n'

export interface TagPreset {
  id: string
  label: string
  width: number
  height: number
}

/** Common sizes. Cases differ by maker, so every value stays editable. */
export const TAG_PRESETS: TagPreset[] = [
  { id: 'land-90x60', get label() { return s.presets['land-90x60'] }, width: 90, height: 60 },
  { id: 'land-100x70', get label() { return s.presets['land-100x70'] }, width: 100, height: 70 },
  { id: 'land-90x55', get label() { return s.presets['land-90x55'] }, width: 90, height: 55 },
  { id: 'card-90x50', get label() { return s.presets['card-90x50'] }, width: 90, height: 50 },
  { id: 'card-86x54', get label() { return s.presets['card-86x54'] }, width: 86, height: 54 },
  { id: 'port-60x90', get label() { return s.presets['port-60x90'] }, width: 60, height: 90 },
  { id: 'port-70x100', get label() { return s.presets['port-70x100'] }, width: 70, height: 100 },
  { id: 'a7', get label() { return s.presets['a7'] }, width: 74, height: 105 },
  { id: 'a6', get label() { return s.presets['a6'] }, width: 105, height: 148 },
]

export interface PaperPreset {
  id: string
  label: string
  width: number
  height: number
}

export const PAPER_PRESETS: PaperPreset[] = [
  { id: 'a4', label: 'A4 (210×297)', width: 210, height: 297 },
  { id: 'a3', label: 'A3 (297×420)', width: 297, height: 420 },
  { id: 'a5', label: 'A5 (148×210)', width: 148, height: 210 },
  { id: 'b5', label: 'B5 (182×257)', width: 182, height: 257 },
  { id: 'b4', label: 'B4 (257×364)', width: 257, height: 364 },
  { id: 'letter', label: 'Letter (216×279)', width: 215.9, height: 279.4 },
  { id: 'custom', get label() { return s.presets.custom }, width: 210, height: 297 },
]

export const SWATCHES = [
  '#000000', '#374151', '#6b7280', '#d1d5db', '#ffffff',
  '#7f1d1d', '#b91c1c', '#ea580c', '#ca8a04', '#15803d',
  '#0f766e', '#1d4ed8', '#1e3a8a', '#6d28d9', '#be185d',
]
