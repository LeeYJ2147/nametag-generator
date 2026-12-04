// All lengths are millimetres unless the name says otherwise.

export type Row = Record<string, string>

export interface DataSet {
  sourceName: string | null
  columns: string[]
  rows: Row[]
  /** column that holds photo file names, used by photo elements */
  photoColumn: string | null
  /** normalized file name (lowercase, no extension) -> asset id */
  photos: Record<string, string>
}

/**
 * How front and back are connected on paper.
 * fold-*   : printed next to each other on the same side, then folded.
 *            "long"/"short" = which edge of the tag becomes the fold.
 * duplex-* : printer double-sided. "long"/"short" = the printer's flip setting
 *            (flip on long edge / flip on short edge of the paper).
 */
export type Connection = 'single' | 'fold-long' | 'fold-short' | 'duplex-long' | 'duplex-short'

/** side: the wearer spins the tag left/right (lanyard). up: flipped top-to-bottom (desk, clip). */
export type FlipStyle = 'side' | 'up'

export interface TagSpec {
  width: number
  height: number
  /** extra background printed past the cut line, so a slightly off cut shows no white edge */
  bleed: number
  connection: Connection
  flipStyle: FlipStyle
  /** turn the back face an extra 180 degrees (for printers or cases that behave differently) */
  backFlip: boolean
}

export interface Adjust {
  brightness: number // -100..100
  contrast: number // -100..100
  saturation: number // -100..100
  blur: number // 0..100
}

export type CondOp = 'eq' | 'neq' | 'contains' | 'empty' | 'notEmpty'
export interface Condition {
  column: string
  op: CondOp
  value: string
}

interface ElBase {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  rotation: number // degrees, clockwise
  opacity: number // 0..1
  locked: boolean
  hidden: boolean
  condition: Condition | null
}

export interface ShapeEl extends ElBase {
  type: 'shape'
  shape: 'rect' | 'ellipse'
  fill: string | null
  radius: number
  stroke: string | null
  strokeWidth: number
}

export interface ImageEl extends ElBase {
  type: 'image'
  assetId: string | null
  radius: number
  fit: 'cover' | 'contain'
  zoom: number // 1 = fit
  offsetX: number // mm, image moved inside its frame
  offsetY: number
  adjust: Adjust
}

export interface PhotoEl extends ElBase {
  type: 'photo'
  radius: number
  fit: 'cover' | 'contain'
}

export type HAlign = 'left' | 'center' | 'right'
export type VAlign = 'top' | 'middle' | 'bottom'

export interface TextEl extends ElBase {
  type: 'text'
  /** may contain {column} placeholders */
  text: string
  fontFamily: string
  fontWeight: number
  fontSize: number // pt
  color: string
  align: HAlign
  valign: VAlign
  tracking: number // 1/1000 em
  lineHeight: number // multiple of font size
  wrap: 'none' | 'word' | 'char'
  maxLines: number // 0 = unlimited
  autoShrink: boolean
  minFontSize: number // pt
}

export interface QrEl extends ElBase {
  type: 'qr'
  text: string
  color: string
  background: string | null
}

export type El = ShapeEl | ImageEl | PhotoEl | TextEl | QrEl
export type ElType = El['type']

export interface Face {
  id: string
  name: string
  background: string
  elements: El[]
  /** id of the ready-made design last put on this face (src/model/designTemplates.ts), if any */
  template?: string
}

export interface Margins {
  top: number
  right: number
  bottom: number
  left: number
}

export type LayoutMode = 'size' | 'count' | 'manual'
export type CutMarks = 'none' | 'corners' | 'outline' | 'both'

export interface SheetSpec {
  paperId: string
  paperW: number // portrait width
  paperH: number // portrait height
  landscape: boolean
  margin: Margins
  gapX: number
  gapY: number
  mode: LayoutMode
  rotateCells: boolean
  cols: number
  rows: number
  /** used in manual mode: top-left of each cell on the page */
  cells: { x: number; y: number }[]
  cutMarks: CutMarks
  foldMarks: boolean
  offsetX: number
  offsetY: number
  backOffsetX: number
  backOffsetY: number
  dpi: number
  guidePage: boolean
  /** "count" mode changed the tag size: the size it had before, and the size count mode set.
   *  Going back to automatic puts the tag back to its own size (unless it was changed again since). */
  countResize?: { fromW: number; fromH: number; toW: number; toH: number }
}

export interface OutputSpec {
  sortBy: string | null
  sortDesc: boolean
  /** indexes into data.rows that should not be printed */
  excluded: number[]
  blanks: number
}

export interface Asset {
  id: string
  name: string
  mime: string
  dataUrl: string
  width: number
  height: number
}

export interface CustomFont {
  id: string
  family: string
  weight: number
  dataUrl: string
}

export interface Project {
  version: 1
  name: string
  data: DataSet
  spec: TagSpec
  faces: Face[]
  sheet: SheetSpec
  output: OutputSpec
  assets: Record<string, Asset>
  customFonts: CustomFont[]
  /** furthest wizard step opened so far; later steps stay locked */
  progress: number
}
