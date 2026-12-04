import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  Columns2,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  Keyboard,
  Layers,
  Lock,
  LockOpen,
  Minus,
  PanelBottom,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  PenLine,
  Plus,
  QrCode,
  Repeat,
  Scan,
  Shapes,
  Square,
  SquareRoundCorner,
  SquareUser,
  Type,
  WandSparkles,
  LayoutTemplate,
} from 'lucide-react'
import { s } from '../../i18n'
import { currentFace, savePanels, useStore, type Tool } from '../../store/useStore'
import { Button, IconButton, Note, Segmented, Select, Tip, cx, pickFiles } from '../../components/ui'
import { PhotoSetup } from '../../components/PhotoSetup'
import { FaceCanvas } from '../../components/FaceCanvas'
import { newElement, newText, uid } from '../../model/defaults'
import type { Asset, El, ElType, ImageEl, QrEl, ShapeEl } from '../../model/types'
import { importImageFile } from '../../lib/assets'
import { faceCount } from '../../lib/imposition'
import { useKey, useNarrow, usePreload } from '../../lib/hooks'
import { goStep } from '../../App'
import { EditorCanvas, PAD } from './EditorCanvas'
import { Props } from './Props'
import { ShortcutSheet } from './ShortcutSheet'
import { TemplateTool } from './TemplateTool'

export function DesignStep() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const faces = project.faces.slice(0, faceCount(project.spec))
  const row = project.data.rows[ui.previewRow] ?? null
  const rows = useMemo(() => [row], [row])
  usePreload(project, faces, rows)
  useShortcuts()
  useEffect(() => savePanels({ panelOpen: ui.panelOpen, inspectorOpen: ui.inspectorOpen }), [ui.panelOpen, ui.inspectorOpen])
  // a phone has room for one panel under the canvas: picking something on the tag shows its settings
  const narrow = useNarrow()
  const picked = ui.selected.length > 0
  const setUI = useStore((st) => st.setUI)
  useEffect(() => {
    if (narrow && picked && useStore.getState().ui.panelOpen) setUI({ panelOpen: false, inspectorOpen: true })
  }, [narrow, picked, setUI])

  // phone: canvas on top, then one panel, then the tool buttons along the bottom
  return (
    <div className="flex h-full max-md:flex-col">
      <ToolRail />
      {ui.panelOpen && (
        <aside
          className={cx(
            'scroll-thin shrink-0 overflow-auto border-r border-line bg-surface max-md:order-2 max-md:h-[45%] max-md:w-full max-md:border-t max-md:border-r-0',
            ui.tool === 'template' ? 'w-[300px]' : 'w-64',
          )}
        >
          <ToolPanel />
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col max-md:order-1 max-md:min-h-0">
        <CanvasBar />
        <div className="min-h-0 flex-1">{ui.preview ? <DesignPreview /> : <EditorArea />}</div>
      </div>
      {ui.inspectorOpen && !(narrow && ui.panelOpen) && (
        <aside className="scroll-thin w-[300px] shrink-0 overflow-auto border-l border-line bg-surface max-md:order-3 max-md:h-[42%] max-md:w-full max-md:border-t max-md:border-l-0">
          <Props />
        </aside>
      )}
      <ShortcutSheet />
    </div>
  )
}

// ---- adding elements ----------------------------------------------------------------

export function addElement(el: El, atBottom = false) {
  const { mutate, setUI } = useStore.getState()
  const face = currentFace(useStore.getState())
  mutate((p) => {
    const f = p.faces.find((x) => x.id === face.id)!
    if (atBottom) f.elements.unshift(el)
    else f.elements.push(el)
  })
  setUI({ selected: [el.id], panImage: false, preview: false })
}

/** a text box reading one list column, stacked under the text already on the face */
function addColumnText(col: string) {
  const st = useStore.getState()
  const { width: W, height: H } = st.project.spec
  const big = s.detect.nameColumn.test(col)
  const t = newText(W, H, `{${col}}`)
  t.name = col
  t.h = big ? Math.round(H * 0.26) : Math.round(H * 0.15)
  t.fontSize = big ? Math.min(32, Math.round(t.h * 2)) : Math.min(14, Math.round(t.h * 1.6))
  t.fontWeight = big ? 700 : 500
  const texts = currentFace(st).elements.filter((e) => e.type === 'text')
  const bottom = texts.length ? Math.max(...texts.map((e) => e.y + e.h)) : H * 0.12
  t.y = bottom + t.h + 2 <= H ? Math.round((bottom + (texts.length ? 2 : 0)) * 10) / 10 : (H - t.h) / 2
  addElement(t)
}

/** one click layout: affiliation / name / title stacked and centred */
function quickLayout(cols: string[]) {
  const st = useStore.getState()
  const { width: W, height: H } = st.project.spec
  const n = cols.length
  const weights = cols.map((c) => (s.detect.nameColumn.test(c) ? 2.2 : 1))
  const total = weights.reduce((a, b) => a + b, 0)
  const usable = H * 0.76
  let y = H * 0.12
  const made = cols.map((c, i) => {
    const big = weights[i] > 1
    const t = newText(W, H, `{${c}}`)
    t.name = c
    t.h = Math.round(((usable * weights[i]) / total) * 10) / 10
    t.y = Math.round(y * 10) / 10
    y += t.h
    t.fontSize = big ? Math.min(34, Math.round(t.h * 2.1)) : Math.min(15, Math.round(t.h * 1.7))
    t.fontWeight = big ? 700 : 500
    t.color = big ? '#111111' : '#4e5968'
    return t
  })
  if (!n) return
  st.mutate((p) => void p.faces.find((f) => f.id === currentFace(st).id)!.elements.push(...made))
  st.setUI({ selected: made.map((m) => m.id), preview: false })
}

function pickLayoutColumns(columns: string[], photo: string | null): string[] {
  const pool = columns.filter((c) => c !== photo && !/mail|메일|전화|phone|연락/i.test(c))
  const find = (re: RegExp) => pool.find((c) => re.test(c))
  const org = find(/소속|부서|기관|회사|팀|org|company|department/i)
  const name = find(s.detect.nameColumn)
  const title = find(/직함|직위|직급|직책|title|position|role/i)
  const picked = [org, name, title].filter(Boolean) as string[]
  return picked.length >= 2 ? picked : pool.slice(0, 3)
}

async function addImageFile(file: File, background: boolean) {
  const asset = await importImageFile(file)
  useStore.getState().mutate((p) => void (p.assets[asset.id] = asset))
  addImageAsset(asset, background)
}

/** keep the picture's own proportions so nothing is cut off; a background covers the tag and may stick out */
function addImageAsset(asset: Asset, background: boolean) {
  const { width: W, height: H, bleed } = useStore.getState().project.spec
  const el = newElement('image', W, H) as ImageEl
  el.assetId = asset.id
  el.fit = 'cover'
  if (background) {
    const k = Math.max((W + 2 * bleed) / asset.width, (H + 2 * bleed) / asset.height)
    el.w = Math.round(asset.width * k * 100) / 100
    el.h = Math.round(asset.height * k * 100) / 100
    el.name = s.design.bgImage
  } else {
    const k = Math.min((W * 0.5) / asset.width, (H * 0.5) / asset.height)
    el.w = Math.round(asset.width * k * 10) / 10
    el.h = Math.round(asset.height * k * 10) / 10
    el.name = asset.name.replace(/\.[^.]+$/, '')
  }
  el.x = Math.round(((W - el.w) / 2) * 100) / 100
  el.y = Math.round(((H - el.h) / 2) * 100) / 100
  addElement(el, background)
}

function addShape(kind: 'rect' | 'round' | 'ellipse' | 'band' | 'line') {
  const { width: W, height: H } = useStore.getState().project.spec
  const el = newElement('shape', W, H) as ShapeEl
  if (kind === 'round') el.radius = Math.round(Math.min(el.w, el.h) * 0.2)
  if (kind === 'ellipse') {
    el.shape = 'ellipse'
    el.w = el.h = Math.round(Math.min(W, H) * 0.4)
    el.x = (W - el.w) / 2
    el.y = (H - el.h) / 2
    el.name = s.design.ellipse
  }
  if (kind === 'band')
    Object.assign(el, {
      x: -5,
      y: H * 0.8,
      w: W + 10,
      h: H * 0.2 + 5,
      radius: 0,
      name: s.design.band,
    })
  if (kind === 'line')
    Object.assign(el, {
      x: W * 0.15,
      y: H / 2,
      w: W * 0.7,
      h: 0.4,
      radius: 0,
      name: s.design.line,
    })
  addElement(el)
}

function addQr(text: string) {
  const { width: W, height: H } = useStore.getState().project.spec
  const el = newElement('qr', W, H) as QrEl
  el.text = text
  addElement(el)
  if (!text) setTimeout(() => document.getElementById('qr-content')?.focus(), 50)
}

// ---- left: tool rail + panel -------------------------------------------------------

const TOOLS: { id: Tool; icon: ReactNode }[] = [
  { id: 'template', icon: <LayoutTemplate size={20} /> },
  { id: 'text', icon: <Type size={20} /> },
  { id: 'shape', icon: <Shapes size={20} /> },
  { id: 'image', icon: <ImageIcon size={20} /> },
  { id: 'photo', icon: <SquareUser size={20} /> },
  { id: 'qr', icon: <QrCode size={20} /> },
  { id: 'layers', icon: <Layers size={20} /> },
]

function ToolRail() {
  const tool = useStore((st) => st.ui.tool)
  const open = useStore((st) => st.ui.panelOpen)
  const setUI = useStore((st) => st.setUI)
  return (
    <nav className="flex w-[72px] shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-3 max-md:order-last max-md:w-full max-md:flex-row max-md:justify-around max-md:gap-0 max-md:border-t max-md:border-r-0 max-md:px-1 max-md:py-1 max-md:pb-[max(0.25rem,env(safe-area-inset-bottom))]">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          // clicking the open tool again folds the panel, like other design tools
          onClick={() => setUI(open && tool === t.id ? { panelOpen: false } : { tool: t.id, panelOpen: true })}
          className={cx(
            'flex h-14 w-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors max-md:h-12 max-md:w-12 max-md:text-[10px]',
            open && tool === t.id ? 'bg-accent-soft text-accent' : 'text-sub hover:bg-panel hover:text-ink',
          )}
        >
          {t.icon}
          {s.design.tools[t.id]}
        </button>
      ))}
      <div className="mt-auto max-md:hidden">
        <IconButton label={open ? s.design.panelClose : s.design.panelOpen} side="right" onClick={() => setUI({ panelOpen: !open })}>
          {open ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </IconButton>
      </div>
    </nav>
  )
}

function ToolPanel() {
  const tool = useStore((st) => st.ui.tool)
  return (
    <div className="p-4">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[17px] font-bold">{s.design.tools[tool]}</h2>
        <IconButton size={28} label={s.design.panelClose} onClick={() => useStore.getState().setUI({ panelOpen: false })}>
          {/* on a phone the panel sits under the canvas, so it folds downward */}
          <PanelLeftClose size={16} className="max-md:hidden" />
          <ChevronDown size={18} className="md:hidden" />
        </IconButton>
      </div>
      {s.design.toolHints[tool] && <p className="mb-4 text-[13px] leading-snug text-muted">{s.design.toolHints[tool]}</p>}
      {tool === 'template' && <TemplateTool />}
      {tool === 'text' && <TextTool />}
      {tool === 'shape' && <ShapeTool />}
      {tool === 'image' && <ImageTool />}
      {tool === 'photo' && <PhotoTool />}
      {tool === 'qr' && <QrTool />}
      {tool === 'layers' && <Layers_ />}
    </div>
  )
}

function PanelLabel({ children }: { children: ReactNode }) {
  return <div className="mt-5 mb-2 text-[12px] font-semibold text-sub first:mt-0">{children}</div>
}

function BigTile({ icon, title, sub, onClick }: { icon: ReactNode; title: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-xl bg-panel p-3 text-left transition-colors hover:bg-panel-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-sub">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold">{title}</span>
        {sub && <span className="block truncate text-[12px] text-muted">{sub}</span>}
      </span>
    </button>
  )
}

function NoListNote() {
  return (
    <div className="rounded-xl bg-panel p-3 text-[13px] text-sub">
      {s.design.noListYet}
      <Button size="sm" variant="soft" className="mt-2 w-full" onClick={() => goStep(0)}>
        {s.design.goList}
      </Button>
    </div>
  )
}

function TextTool() {
  const data = useStore((st) => st.project.data)
  const cols = data.columns.filter((c) => c !== data.photoColumn)
  const layoutCols = pickLayoutColumns(data.columns, data.photoColumn)
  const { width: W, height: H } = useStore((st) => st.project.spec)
  return (
    <>
      {cols.length ? (
        <>
          <BigTile icon={<WandSparkles size={18} />} title={s.design.quickLayout} sub={layoutCols.join(' · ')} onClick={() => quickLayout(layoutCols)} />
          <PanelLabel>{s.design.fromList}</PanelLabel>
          <div className="flex flex-wrap gap-1.5">
            {cols.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => addColumnText(c)}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-panel px-3.5 text-[14px] font-medium hover:bg-accent-soft hover:text-accent"
              >
                <Plus size={14} /> {c}
              </button>
            ))}
          </div>
        </>
      ) : (
        <NoListNote />
      )}
      <PanelLabel>{s.design.freeText}</PanelLabel>
      <BigTile icon={<PenLine size={18} />} title={s.design.addFreeText} sub={s.design.addFreeTextSub} onClick={() => addElement(newText(W, H, s.design.sampleText))} />
    </>
  )
}

function ShapeTool() {
  const tiles: [Parameters<typeof addShape>[0], ReactNode, string][] = [
    ['rect', <Square key="rect" size={26} />, s.design.shape],
    ['round', <SquareRoundCorner key="round" size={26} />, s.design.roundRect],
    ['ellipse', <Circle key="ellipse" size={26} />, s.design.ellipse],
    ['band', <PanelBottom key="band" size={26} />, s.design.band],
    ['line', <Minus key="line" size={26} />, s.design.line],
  ]
  return (
    <div className="grid grid-cols-2 gap-2">
      {tiles.map(([k, icon, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => addShape(k)}
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl bg-panel text-[13px] font-medium text-sub hover:bg-panel-2 hover:text-ink"
        >
          {icon}
          {label}
        </button>
      ))}
    </div>
  )
}

function ImageTool() {
  const assets = useStore((st) => st.project.assets)
  const photos = useStore((st) => st.project.data.photos)
  const photoIds = new Set(Object.values(photos))
  const mine = Object.values(assets).filter((a) => !photoIds.has(a.id))
  const pick = async (bg: boolean) => {
    const [f] = await pickFiles('image/*')
    if (f) void addImageFile(f, bg)
  }
  return (
    <>
      <div className="space-y-2">
        <BigTile icon={<Scan size={18} />} title={s.design.asBackground} sub={s.design.asBackgroundSub} onClick={() => pick(true)} />
        <BigTile icon={<ImagePlus size={18} />} title={s.design.asImage} sub={s.design.asImageSub} onClick={() => pick(false)} />
      </div>
      {mine.length > 0 && (
        <>
          <PanelLabel>{s.design.uploaded}</PanelLabel>
          <div className="grid grid-cols-3 gap-1.5">
            {mine.map((a) => (
              <Tip key={a.id} label={s.design.reuseImage}>
                <button type="button" onClick={() => addImageAsset(a, false)} className="aspect-square w-full overflow-hidden rounded-lg bg-panel hover:ring-2 hover:ring-accent">
                  <img src={a.dataUrl} alt={a.name} className="h-full w-full object-cover" />
                </button>
              </Tip>
            ))}
          </div>
        </>
      )}
    </>
  )
}

function PhotoTool() {
  const { width: W, height: H } = useStore((st) => st.project.spec)
  return (
    <>
      <BigTile icon={<SquareUser size={18} />} title={s.design.addPhotoSlot} sub={s.design.addPhotoSlotSub} onClick={() => addElement(newElement('photo', W, H))} />
      <PanelLabel>{s.design.photoFiles}</PanelLabel>
      <PhotoSetup />
    </>
  )
}

function QrTool() {
  const data = useStore((st) => st.project.data)
  return (
    <>
      <BigTile icon={<PenLine size={18} />} title={s.design.qrTyped} sub={s.design.qrTypedSub} onClick={() => addQr('')} />
      <PanelLabel>{s.design.qrFromList}</PanelLabel>
      {data.columns.length ? (
        <div className="flex flex-wrap gap-1.5">
          {data.columns.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => addQr(`{${c}}`)}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-panel px-3.5 text-[14px] font-medium hover:bg-accent-soft hover:text-accent"
            >
              <Plus size={14} /> {c}
            </button>
          ))}
        </div>
      ) : (
        <NoListNote />
      )}
    </>
  )
}

const TYPE_ICON: Record<ElType, ReactNode> = {
  text: <Type size={15} />,
  shape: <Square size={15} />,
  image: <ImageIcon size={15} />,
  photo: <SquareUser size={15} />,
  qr: <QrCode size={15} />,
}

function Layers_() {
  const face = useStore(currentFace)
  const selected = useStore((st) => st.ui.selected)
  const { setUI, mutate } = useStore.getState()
  const listRef = useRef<HTMLUListElement>(null)
  // drag state: which row, where it started, and the gap (0..n) it would drop into
  const [drag, setDrag] = useState<{
    id: string
    y0: number
    moved: boolean
    gap: number
  } | null>(null)
  const justDragged = useRef(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const list = [...face.elements].reverse() // top of the list = front-most
  const toggle = (id: string, key: 'hidden' | 'locked') =>
    mutate((p) => {
      const el = p.faces.find((f) => f.id === face.id)?.elements.find((e) => e.id === id)
      if (el) el[key] = !el[key]
    })
  const rename = (id: string, name: string) =>
    mutate((p) => {
      const el = p.faces.find((f) => f.id === face.id)?.elements.find((e) => e.id === id)
      if (el && name.trim()) el.name = name.trim()
    })
  /** the gap nearest the pointer: every row's middle splits "above" from "below", so anywhere counts */
  const gapAt = (y: number) => {
    const rows = [...(listRef.current?.children ?? [])] as HTMLElement[]
    return rows.filter((r) => {
      const b = r.getBoundingClientRect()
      return b.top + b.height / 2 < y
    }).length
  }
  const drop = (id: string, gap: number) => {
    const from = list.findIndex((e) => e.id === id)
    if (gap === from || gap === from + 1) return // dropped where it already is
    const order = list.filter((e) => e.id !== id)
    order.splice(gap > from ? gap - 1 : gap, 0, list[from])
    const ids = order.map((e) => e.id).reverse()
    mutate((p) => {
      const f = p.faces.find((x) => x.id === face.id)!
      f.elements = ids.map((i) => f.elements.find((e) => e.id === i)!)
    })
  }
  if (!list.length) return <Note>{s.design.emptyLayers}</Note>
  return (
    <ul ref={listRef} className="select-none">
      {list.map((el, i) => {
        const dragging = drag?.moved && drag.id === el.id
        const lineAbove = drag?.moved && drag.gap === i
        const lineBelow = drag?.moved && i === list.length - 1 && drag.gap === list.length
        return (
          <li
            key={el.id}
            onPointerDown={(e) => {
              if (e.button !== 0 || (e.target as HTMLElement).closest('button, input')) return
              ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
              setDrag({ id: el.id, y0: e.clientY, moved: false, gap: i })
            }}
            onPointerMove={(e) => {
              if (!drag || drag.id !== el.id) return
              if (!drag.moved && Math.abs(e.clientY - drag.y0) < 4) return
              setDrag({ ...drag, moved: true, gap: gapAt(e.clientY) })
            }}
            onPointerUp={() => {
              if (drag?.moved) {
                drop(drag.id, drag.gap)
                justDragged.current = true
              }
              setDrag(null)
            }}
            onPointerCancel={() => setDrag(null)}
            onClick={(e) => {
              if (justDragged.current) return void (justDragged.current = false)
              setUI({
                selected: e.shiftKey ? (selected.includes(el.id) ? selected.filter((x) => x !== el.id) : [...selected, el.id]) : [el.id],
                panImage: false,
                preview: false,
              })
            }}
            onDoubleClick={() => setRenaming(el.id)}
            className="relative py-px"
          >
            {lineAbove && <span className="pointer-events-none absolute -top-px right-1 left-1 h-0.5 rounded-full bg-accent" />}
            {lineBelow && <span className="pointer-events-none absolute right-1 -bottom-px left-1 h-0.5 rounded-full bg-accent" />}
            <div
              className={cx(
                'group flex h-10 items-center gap-2 rounded-lg pr-1 pl-1',
                drag?.moved ? 'cursor-grabbing' : 'cursor-grab',
                selected.includes(el.id) ? 'bg-accent-soft text-accent' : 'hover:bg-panel',
                el.hidden && 'opacity-50',
                dragging && 'opacity-40',
              )}
            >
              <GripVertical size={14} className="shrink-0 text-faint" />
              <span className="text-muted">{TYPE_ICON[el.type]}</span>
              {renaming === el.id ? (
                <input
                  autoFocus
                  defaultValue={el.name}
                  aria-label={s.design.name}
                  className="h-7 min-w-0 flex-1 rounded-md bg-surface px-1.5 text-[13px] text-ink outline-2 outline-accent"
                  onBlur={(e) => {
                    rename(el.id, e.target.value)
                    setRenaming(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                />
              ) : (
                <span className="min-w-0 flex-1 truncate text-[13px]">
                  {el.name}
                  {el.condition && <span className="ml-1 text-[11px] text-muted">· {s.design.condTag}</span>}
                </span>
              )}
              <span className={cx('flex', !el.locked && !el.hidden && 'invisible group-hover:visible')}>
                <IconButton size={26} label={el.locked ? s.design.unlock : s.design.lock} active={el.locked} onClick={(e) => (e.stopPropagation(), toggle(el.id, 'locked'))}>
                  {el.locked ? <Lock size={13} /> : <LockOpen size={13} />}
                </IconButton>
                <IconButton size={26} label={el.hidden ? s.design.show : s.design.hide} active={el.hidden} onClick={(e) => (e.stopPropagation(), toggle(el.id, 'hidden'))}>
                  {el.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                </IconButton>
              </span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ---- centre: the editing area (one face, or both side by side) -------------------------------

function EditorArea() {
  const project = useStore((st) => st.project)
  const faceIndex = useStore((st) => st.ui.faceIndex)
  const editLayout = useStore((st) => st.ui.editLayout)
  const narrow = useNarrow()
  const faces = project.faces.slice(0, faceCount(project.spec))
  // a phone is too narrow for both faces side by side
  const side = faces.length > 1 && editLayout === 'side' && !narrow
  // one face: the editor itself softly changes face (the workspace never moves)
  if (!side) return <EditorCanvas />
  return (
    <div className="flex h-full">
      {faces.map((f, i) => (
        <div key={i} className={cx('relative min-w-0 flex-1', i > 0 && 'border-l border-line')}>
          {i === faceIndex ? <EditorCanvas /> : <OtherFace index={i} />}
          <span
            className={cx(
              'pointer-events-none absolute top-3 left-3 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors',
              i === faceIndex ? 'bg-accent text-white' : 'bg-surface text-sub shadow-sm',
            )}
          >
            {f.name}
          </span>
        </div>
      ))}
    </div>
  )
}

/** the face not being edited, drawn at the same size as the editor beside it; a click makes it the one being edited */
function OtherFace({ index }: { index: number }) {
  const project = useStore((st) => st.project)
  const previewRow = useStore((st) => st.ui.previewRow)
  const setUI = useStore((st) => st.setUI)
  const face = project.faces[index]
  const { width: W, height: H } = project.spec
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ w: 400, h: 400 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setRoom({ w: el.clientWidth, h: el.clientHeight }) // real size before the first paint
    const ro = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // same fit rule as the editor, so both faces show at the same size
  const scale = Math.max(0.5, Math.min((room.w - 48) / (W + PAD * 2), (room.h - 48) / (H + PAD * 2)))
  return (
    <div ref={box} className="flex h-full items-center justify-center bg-work">
      <Tip label={s.design.editThisFace(face.name)} side="bottom">
        <button
          type="button"
          onClick={() => setUI({ faceIndex: index, selected: [], panImage: false })}
          className="group relative block cursor-pointer shadow-[0_6px_20px_rgba(0,0,0,0.12)] outline-2 outline-offset-4 outline-transparent transition-[outline-color] hover:outline-accent"
        >
          <FaceCanvas face={face} project={project} row={project.data.rows[previewRow] ?? null} width={W * scale} />
          <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
            <span className="flex items-center gap-1.5 rounded-full bg-ink/85 px-3 py-1.5 text-[13px] font-medium text-surface">
              <Pencil size={13} /> {s.design.editThisFace(face.name)}
            </span>
          </span>
        </button>
      </Tip>
    </div>
  )
}

// ---- centre: bar above the canvas, preview ---------------------------------------------------

const ZOOMS = [2, 3, 4, 6, 8, 12]
const pct = (z: number) => Math.round((z / 3.78) * 100)

function CanvasBar() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const setUI = useStore((st) => st.setUI)
  const faces = project.faces.slice(0, faceCount(project.spec))
  const rows = project.data.rows
  const firstCols = project.data.columns.slice(0, 2)
  const cur = Math.min(ui.previewRow, Math.max(0, rows.length - 1))
  const rowLabel = (i: number) => {
    const r = rows[i]
    return `${i + 1}. ${firstCols
      .map((c) => r[c])
      .filter(Boolean)
      .join(' · ')}`
  }
  const narrow = useNarrow()
  const zoomStep = (dir: 1 | -1) => {
    const z = ui.zoom === 'fit' ? 3.78 : ui.zoom
    const next = dir > 0 ? ZOOMS.find((x) => x > z + 0.01) : [...ZOOMS].reverse().find((x) => x < z - 0.01)
    if (next) setUI({ zoom: next })
  }
  // the bar sizes itself to its own width, so folding panels or a small window never squeezes it
  return (
    <div className="@container shrink-0 border-b border-line bg-surface">
      <div className="flex h-14 items-center gap-2 px-3 @3xl:gap-3 @3xl:px-4">
        {faces.length > 1 ? (
          <Segmented
            className="shrink-0"
            value={ui.faceIndex}
            onChange={(i) =>
              setUI({
                faceIndex: i,
                selected: [],
                panImage: false,
                preview: false,
              })
            }
            options={faces.map((f, i) => ({ value: i, label: f.name }))}
          />
        ) : (
          <span className="shrink-0 text-[14px] font-semibold whitespace-nowrap">{faces[0].name}</span>
        )}
        {faces.length > 1 && !narrow && (
          <IconButton
            label={s.design.editBoth}
            active={ui.editLayout === 'side' && !ui.preview}
            aria-pressed={ui.editLayout === 'side'}
            onClick={() => setUI({ editLayout: ui.editLayout === 'side' ? 'one' : 'side', preview: false })}
          >
            <Columns2 size={17} />
          </IconButton>
        )}

        <div className="mx-auto flex min-w-0 items-center gap-1">
          {rows.length ? (
            <>
              <IconButton label={s.design.prevPerson} disabled={cur <= 0} onClick={() => setUI({ previewRow: cur - 1 })}>
                <ChevronLeft size={18} />
              </IconButton>
              <span className="hidden min-w-0 @xl:inline-flex">
                <Tip label={s.design.previewRowHint} side="bottom" className="min-w-0">
                  <Select className="w-40 @4xl:w-52" value={cur} onChange={(v) => setUI({ previewRow: v })} options={rows.slice(0, 2000).map((_, i) => ({ value: i, label: rowLabel(i) }))} />
                </Tip>
              </span>
              <span className="px-1 text-[13px] font-medium whitespace-nowrap text-sub tabular-nums @xl:hidden">
                {cur + 1} / {rows.length}
              </span>
              <IconButton label={s.design.nextPerson} disabled={cur >= rows.length - 1} onClick={() => setUI({ previewRow: cur + 1 })}>
                <ChevronRight size={18} />
              </IconButton>
            </>
          ) : (
            <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={() => goStep(0)}>
              {s.design.noRows}
            </Button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {ui.panImage && !ui.preview && (
            <Button size="sm" variant="primary" className="whitespace-nowrap" onClick={() => setUI({ panImage: false })}>
              {s.design.panDone}
            </Button>
          )}
          {!ui.preview && (
            <>
              <span className="hidden @2xl:contents">
                <IconButton label={s.design.zoomOut} onClick={() => zoomStep(-1)}>
                  <Minus size={16} />
                </IconButton>
              </span>
              <span className="hidden @lg:contents">
                <Tip label={s.design.fit} side="bottom">
                  <button type="button" className="h-8 w-12 rounded-lg text-[13px] font-medium whitespace-nowrap tabular-nums text-sub hover:bg-panel" onClick={() => setUI({ zoom: 'fit' })}>
                    {ui.zoom === 'fit' ? s.design.fitShort : `${pct(ui.zoom)}%`}
                  </button>
                </Tip>
              </span>
              <span className="hidden @2xl:contents">
                <IconButton label={s.design.zoomIn} onClick={() => zoomStep(1)}>
                  <Plus size={16} />
                </IconButton>
              </span>
              <span className="hidden @xl:inline-flex">
                <IconButton label={s.design.shortcutsHint} side="bottom" onClick={() => setUI({ shortcuts: true })}>
                  <Keyboard size={17} />
                </IconButton>
              </span>
              <span className="mx-1 hidden h-5 w-px bg-line @lg:block" />
            </>
          )}
          <Segmented
            size="sm"
            value={ui.preview ? 1 : 0}
            onChange={(v) => setUI(v === 1 ? { preview: true, panImage: false, selected: [] } : { preview: false })}
            options={[
              {
                value: 0,
                title: s.design.modeEdit,
                label: (
                  <>
                    <Pencil size={13} /> <span className="hidden @3xl:inline">{s.design.modeEdit}</span>
                  </>
                ),
              },
              {
                value: 1,
                title: s.design.modePreview,
                label: (
                  <>
                    <Eye size={14} /> <span className="hidden @3xl:inline">{s.design.modePreview}</span>
                  </>
                ),
              },
            ]}
          />
          <IconButton label={ui.inspectorOpen ? s.design.inspectorClose : s.design.inspectorOpen} side="bottom" onClick={() => setUI({ inspectorOpen: !ui.inspectorOpen })}>
            {ui.inspectorOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
          </IconButton>
        </div>
      </div>
    </div>
  )
}

/** the finished tag for the chosen person, without guides or placeholders.
 *  With two faces it turns over like the real tag, the same way as on the size step. */
function DesignPreview() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const setUI = useStore((st) => st.setUI)
  const faces = project.faces.slice(0, faceCount(project.spec))
  const row = project.data.rows[ui.previewRow] ?? null
  const { width: W, height: H, flipStyle } = project.spec
  const two = faces.length > 1
  const side = two && ui.previewLayout === 'side'
  const [turned, setTurned] = useState(ui.faceIndex === 1)
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ w: 800, h: 600 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setRoom({ w: el.clientWidth, h: el.clientHeight }) // real size before the first paint
    const ro = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // as large as the space allows, leaving room for the bar underneath
  const BAR = two ? 76 : 0
  const GAP = 40 // px between the two faces side by side
  const LABEL = 30 // face name under each face
  const fit = (w: number, h: number) => Math.max(80, Math.min(w, (h * W) / H, W * 8))
  // side by side: in a row or stacked, whichever lets the faces be bigger
  const inRow = fit((room.w - GAP) / 2, room.h - BAR - LABEL)
  const inCol = fit(room.w, (room.h - BAR - GAP - LABEL * 2) / 2)
  const stacked = inCol > inRow
  const width = side ? Math.max(inRow, inCol) : fit(room.w, room.h - BAR)
  const axis = flipStyle === 'side' ? 'rotateY' : 'rotateX'
  const card = 'absolute inset-0 shadow-[0_8px_28px_rgba(0,0,0,0.16)]'
  const shownFace = turned ? 1 : 0
  // switching one / side by side: the faces settle into their new places with a short fade
  const facesRef = useRef<HTMLDivElement>(null)
  const firstLayout = useRef(true)
  useLayoutEffect(() => {
    if (firstLayout.current) {
      firstLayout.current = false
      return
    }
    facesRef.current?.animate(
      [
        { opacity: 0, transform: 'scale(0.97)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }, [side])
  return (
    <div className="relative h-full overflow-auto bg-work p-8">
      <div ref={box} className="flex h-full min-h-0 flex-col items-center justify-center" style={{ paddingBottom: BAR }}>
        <div ref={facesRef} className="flex items-center justify-center">
          {side ? (
          <div className={cx('flex items-center', stacked ? 'flex-col' : 'flex-row')} style={{ gap: stacked ? GAP - LABEL : GAP }}>
            {faces.map((f, i) => (
              <Tip key={f.id} label={s.design.editThisFace(f.name)} side="bottom">
                <button type="button" className="group flex flex-col items-center" onClick={() => setUI({ preview: false, faceIndex: i })}>
                  <span className="block shadow-[0_8px_28px_rgba(0,0,0,0.16)] transition-shadow group-hover:shadow-[0_10px_32px_rgba(0,0,0,0.22)]">
                    <FaceCanvas face={f} project={project} row={row} width={width} />
                  </span>
                  <span className="mt-2.5 flex h-5 items-center gap-1 text-[12px] font-medium text-sub group-hover:text-ink">
                    {f.name}
                    <Pencil size={12} className="opacity-0 transition-opacity group-hover:opacity-100" />
                  </span>
                </button>
              </Tip>
            ))}
          </div>
        ) : two ? (
          <button
            type="button"
            aria-label={turned ? s.spec.seeFront : s.spec.seeBack}
            onClick={() => setTurned(!turned)}
            style={{ perspective: 1200, width, height: (width * H) / W }}
            className="shrink-0 cursor-pointer"
          >
            <div className="relative h-full w-full transition-transform duration-700" style={{ transformStyle: 'preserve-3d', transform: turned ? `${axis}(180deg)` : 'none' }}>
              <div className={card} style={{ backfaceVisibility: 'hidden' }}>
                <FaceCanvas face={faces[0]} project={project} row={row} width={width} />
              </div>
              <div className={card} style={{ backfaceVisibility: 'hidden', transform: `${axis}(180deg)` }}>
                <FaceCanvas face={faces[1]} project={project} row={row} width={width} />
              </div>
            </div>
          </button>
        ) : (
          <button type="button" onClick={() => setUI({ preview: false })} className="shrink-0 shadow-[0_8px_28px_rgba(0,0,0,0.16)]">
            <FaceCanvas face={faces[0]} project={project} row={row} width={width} />
          </button>
        )}
        </div>
      </div>
      {two && (
        // a small floating bar, like the page controls in a slide editor. It stays put at the bottom;
        // the buttons that only make sense for one face fold away smoothly in side-by-side view.
        <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center rounded-xl bg-surface p-1 shadow-[0_2px_10px_rgba(0,0,0,0.08)]">
            <Segmented
              size="sm"
              value={ui.previewLayout}
              onChange={(v) => setUI({ previewLayout: v })}
              options={[
                { value: 'flip', label: s.design.viewOne },
                { value: 'side', label: s.design.viewBoth },
              ]}
            />
            {/* a grid column sliding between 0 and its full width folds the buttons smoothly */}
            <span
              inert={side}
              className={cx(
                'grid transition-[grid-template-columns,opacity] duration-[400ms] ease-[cubic-bezier(.4,0,.2,1)]',
                side ? 'grid-cols-[0fr] opacity-0' : 'grid-cols-[1fr] opacity-100',
              )}
            >
              <span className="flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap">
              <span className="mx-1 h-5 w-px shrink-0 bg-line" />
              <Button size="sm" variant="ghost" onClick={() => setTurned(!turned)}>
                <Repeat size={15} /> {turned ? s.spec.seeFront : s.spec.seeBack}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setUI({ preview: false, faceIndex: shownFace })}>
                <Pencil size={14} /> {s.design.editThisFace(faces[shownFace].name)}
              </Button>
              </span>
            </span>
          </div>
      )}
    </div>
  )
}

// ---- shared actions ---------------------------------------------------------------

export function duplicateSelected(otherFace = false) {
  const st = useStore.getState()
  const face = currentFace(st)
  const els = face.elements.filter((e) => st.ui.selected.includes(e.id))
  if (!els.length) return
  const copies = els.map((e) => ({
    ...structuredClone(e),
    id: uid(),
    x: otherFace ? e.x : e.x + 2,
    y: otherFace ? e.y : e.y + 2,
  }))
  const targetIdx = otherFace ? (st.ui.faceIndex === 0 ? 1 : 0) : st.ui.faceIndex
  st.mutate((p) => void p.faces[targetIdx]?.elements.push(...copies))
  if (!otherFace) st.setUI({ selected: copies.map((c) => c.id) })
  else st.setUI({ notice: s.design.copiedToOther })
}

// copied elements live here (not the system clipboard), so they can be pasted on the other face too
let clipboard: El[] = []
let pasteCount = 0

export function copySelected(cut = false) {
  const st = useStore.getState()
  const els = currentFace(st).elements.filter((e) => st.ui.selected.includes(e.id))
  if (!els.length) return
  clipboard = els.map((e) => structuredClone(e))
  pasteCount = 0
  if (cut) deleteSelected()
}

export function pasteClipboard() {
  if (!clipboard.length) return
  const st = useStore.getState()
  const face = currentFace(st)
  pasteCount++
  // pasting where the originals still sit nudges the copies so they can be seen
  const clash = clipboard.some((c) => face.elements.some((e) => e.x === c.x && e.y === c.y))
  const off = clash ? 2 * pasteCount : 0
  const copies = clipboard.map((c) => ({
    ...structuredClone(c),
    id: uid(),
    x: c.x + off,
    y: c.y + off,
    locked: false,
  }))
  st.mutate((p) => void p.faces.find((f) => f.id === face.id)!.elements.push(...copies))
  st.setUI({ selected: copies.map((c) => c.id), panImage: false })
}

export const hasClipboard = () => clipboard.length > 0

/** move the selection one step or all the way towards the front or the back */
export function reorderSelected(dir: 'front' | 'back' | 'up' | 'down') {
  const st = useStore.getState()
  const face = currentFace(st)
  const sel = new Set(st.ui.selected)
  if (!sel.size) return
  st.mutate((p) => {
    const f = p.faces.find((x) => x.id === face.id)!
    const els = f.elements
    if (dir === 'front' || dir === 'back') {
      const picked = els.filter((e) => sel.has(e.id))
      const rest = els.filter((e) => !sel.has(e.id))
      f.elements = dir === 'front' ? [...rest, ...picked] : [...picked, ...rest]
      return
    }
    // one step: walk from the side we move towards so neighbours in the selection keep their order
    const idx = els.map((_, i) => i)
    if (dir === 'up') idx.reverse()
    for (const i of idx) {
      const j = dir === 'up' ? i + 1 : i - 1
      if (sel.has(els[i].id) && j >= 0 && j < els.length && !sel.has(els[j].id)) [els[i], els[j]] = [els[j], els[i]]
    }
  })
}

export function deleteSelected() {
  const st = useStore.getState()
  const face = currentFace(st)
  const sel = st.ui.selected
  if (!sel.length) return
  st.mutate((p) => {
    const f = p.faces.find((x) => x.id === face.id)!
    f.elements = f.elements.filter((e) => !sel.includes(e.id))
  })
  st.setUI({ selected: [], panImage: false })
}

function useShortcuts() {
  useKey((e) => {
    const st = useStore.getState()
    const mod = e.ctrlKey || e.metaKey
    if (e.key === 'Escape') return st.setUI(st.ui.panImage ? { panImage: false } : st.ui.preview ? { preview: false } : { selected: [] })
    if ((e.key === '?' || (e.shiftKey && e.code === 'Slash')) && !mod) return st.setUI({ shortcuts: true })
    if (st.ui.preview) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return deleteSelected()
    }
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      return duplicateSelected()
    }
    if (mod && e.key.toLowerCase() === 'c') return copySelected()
    if (mod && e.key.toLowerCase() === 'x') return copySelected(true)
    if (mod && e.key.toLowerCase() === 'v') {
      e.preventDefault()
      return pasteClipboard()
    }
    if (mod && (e.key === ']' || e.key === '[')) {
      e.preventDefault()
      return reorderSelected(e.key === ']' ? (e.shiftKey ? 'front' : 'up') : e.shiftKey ? 'back' : 'down')
    }
    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      return st.setUI({
        selected: currentFace(st)
          .elements.filter((x) => !x.locked)
          .map((x) => x.id),
      })
    }
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const a = arrows[e.key]
    if (a && st.ui.selected.length) {
      e.preventDefault()
      const step = e.shiftKey ? 5 : 0.5
      const face = currentFace(st)
      st.mutate(
        (p) => {
          for (const el of p.faces.find((x) => x.id === face.id)!.elements)
            if (st.ui.selected.includes(el.id) && !el.locked) {
              el.x = Math.round((el.x + a[0] * step) * 100) / 100
              el.y = Math.round((el.y + a[1] * step) * 100) / 100
            }
        },
        { coalesce: 'nudge' },
      )
    }
  }, [])
}

export { addImageFile, addImageAsset }
