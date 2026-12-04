import { useMemo, useState, type ReactNode } from 'react'
import {
  ChevronLeft,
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
  PenLine,
  Plus,
  QrCode,
  Scan,
  Shapes,
  Square,
  SquareRoundCorner,
  SquareUser,
  Type,
  WandSparkles,
} from 'lucide-react'
import { s } from '../../i18n'
import { currentFace, useStore, type Tool } from '../../store/useStore'
import { Button, IconButton, Note, Segmented, Select, Tip, cx, pickFiles } from '../../components/ui'
import { PhotoSetup } from '../../components/PhotoSetup'
import { FaceCanvas } from '../../components/FaceCanvas'
import { newElement, newText, uid } from '../../model/defaults'
import type { Asset, El, ElType, ImageEl, QrEl, ShapeEl } from '../../model/types'
import { importImageFile } from '../../lib/assets'
import { faceCount } from '../../lib/imposition'
import { useKey, usePreload } from '../../lib/hooks'
import { goStep } from '../../App'
import { EditorCanvas } from './EditorCanvas'
import { Props } from './Props'

export function DesignStep() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const faces = project.faces.slice(0, faceCount(project.spec))
  const row = project.data.rows[ui.previewRow] ?? null
  const rows = useMemo(() => [row], [row])
  usePreload(project, faces, rows)
  useShortcuts()

  return (
    <div className="flex h-full">
      <ToolRail />
      <aside className="scroll-thin w-64 shrink-0 overflow-auto border-r border-line bg-white">
        <ToolPanel />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <CanvasBar />
        <div className="min-h-0 flex-1">{ui.preview ? <DesignPreview /> : <EditorCanvas />}</div>
      </div>
      <aside className="scroll-thin w-[300px] shrink-0 overflow-auto border-l border-line bg-white">
        <Props />
      </aside>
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
  if (kind === 'band') Object.assign(el, { x: -5, y: H * 0.8, w: W + 10, h: H * 0.2 + 5, radius: 0, name: s.design.band })
  if (kind === 'line') Object.assign(el, { x: W * 0.15, y: H / 2, w: W * 0.7, h: 0.4, radius: 0, name: s.design.line })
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
  { id: 'text', icon: <Type size={20} /> },
  { id: 'shape', icon: <Shapes size={20} /> },
  { id: 'image', icon: <ImageIcon size={20} /> },
  { id: 'photo', icon: <SquareUser size={20} /> },
  { id: 'qr', icon: <QrCode size={20} /> },
  { id: 'layers', icon: <Layers size={20} /> },
]

function ToolRail() {
  const tool = useStore((st) => st.ui.tool)
  const setUI = useStore((st) => st.setUI)
  return (
    <nav className="flex w-[72px] shrink-0 flex-col items-center gap-1 border-r border-line bg-white py-3">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => setUI({ tool: t.id })}
          className={cx(
            'flex h-14 w-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors',
            tool === t.id ? 'bg-accent-soft text-accent' : 'text-sub hover:bg-panel hover:text-ink',
          )}
        >
          {t.icon}
          {s.design.tools[t.id]}
        </button>
      ))}
    </nav>
  )
}

function ToolPanel() {
  const tool = useStore((st) => st.ui.tool)
  return (
    <div className="p-4">
      <h2 className="mb-1 text-[17px] font-bold">{s.design.tools[tool]}</h2>
      <p className="mb-4 text-[13px] leading-snug text-muted">{s.design.toolHints[tool]}</p>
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
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-sub">{icon}</span>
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
        <button key={k} type="button" onClick={() => addShape(k)} className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl bg-panel text-[13px] font-medium text-sub hover:bg-panel-2 hover:text-ink">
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
  const [dragId, setDragId] = useState<string | null>(null)
  const list = [...face.elements].reverse()
  const toggle = (id: string, key: 'hidden' | 'locked') =>
    mutate((p) => {
      const el = p.faces.find((f) => f.id === face.id)?.elements.find((e) => e.id === id)
      if (el) el[key] = !el[key]
    })
  const moveTo = (id: string, targetId: string) =>
    mutate((p) => {
      const els = p.faces.find((f) => f.id === face.id)!.elements
      const from = els.findIndex((e) => e.id === id)
      const [el] = els.splice(from, 1)
      const to = els.findIndex((e) => e.id === targetId)
      els.splice(from <= to ? to + 1 : to, 0, el)
    })
  if (!list.length) return <Note>{s.design.emptyLayers}</Note>
  return (
    <ul className="space-y-0.5">
      {list.map((el) => (
        <li
          key={el.id}
          draggable
          onDragStart={() => setDragId(el.id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragId && dragId !== el.id) moveTo(dragId, el.id)
            setDragId(null)
          }}
          onClick={(e) =>
            setUI({
              selected: e.shiftKey ? (selected.includes(el.id) ? selected.filter((x) => x !== el.id) : [...selected, el.id]) : [el.id],
              panImage: false,
              preview: false,
            })
          }
          className={cx(
            'group flex h-10 cursor-pointer items-center gap-2 rounded-lg pr-1 pl-1',
            selected.includes(el.id) ? 'bg-accent-soft text-accent' : 'hover:bg-panel',
            el.hidden && 'opacity-50',
          )}
        >
          <GripVertical size={14} className="shrink-0 cursor-grab text-[#c4cad1]" />
          <span className="text-muted">{TYPE_ICON[el.type]}</span>
          <span className="min-w-0 flex-1 truncate text-[13px]">
            {el.name}
            {el.condition && <span className="ml-1 text-[11px] text-muted">· {s.design.condTag}</span>}
          </span>
          <span className={cx('flex', !el.locked && !el.hidden && 'invisible group-hover:visible')}>
            <IconButton size={26} label={el.locked ? s.design.unlock : s.design.lock} active={el.locked} onClick={(e) => (e.stopPropagation(), toggle(el.id, 'locked'))}>
              {el.locked ? <Lock size={13} /> : <LockOpen size={13} />}
            </IconButton>
            <IconButton size={26} label={el.hidden ? s.design.show : s.design.hide} active={el.hidden} onClick={(e) => (e.stopPropagation(), toggle(el.id, 'hidden'))}>
              {el.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
            </IconButton>
          </span>
        </li>
      ))}
    </ul>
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
    return `${i + 1}. ${firstCols.map((c) => r[c]).filter(Boolean).join(' · ')}`
  }
  const zoomStep = (dir: 1 | -1) => {
    const z = ui.zoom === 'fit' ? 3.78 : ui.zoom
    const next = dir > 0 ? ZOOMS.find((x) => x > z + 0.01) : [...ZOOMS].reverse().find((x) => x < z - 0.01)
    if (next) setUI({ zoom: next })
  }
  return (
    <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-white px-4">
      {faces.length > 1 ? (
        <Segmented
          value={ui.faceIndex}
          onChange={(i) => setUI({ faceIndex: i, selected: [], panImage: false, preview: false })}
          options={faces.map((f, i) => ({ value: i, label: f.name }))}
        />
      ) : (
        <span className="text-[14px] font-semibold">{faces[0].name}</span>
      )}

      <div className="mx-auto flex items-center gap-1">
        {rows.length ? (
          <>
            <IconButton label={s.design.prevPerson} disabled={cur <= 0} onClick={() => setUI({ previewRow: cur - 1 })}>
              <ChevronLeft size={18} />
            </IconButton>
            <Tip label={s.design.previewRowHint} side="bottom">
              <Select className="w-52" value={cur} onChange={(v) => setUI({ previewRow: v })} options={rows.slice(0, 2000).map((_, i) => ({ value: i, label: rowLabel(i) }))} />
            </Tip>
            <IconButton label={s.design.nextPerson} disabled={cur >= rows.length - 1} onClick={() => setUI({ previewRow: cur + 1 })}>
              <ChevronRight size={18} />
            </IconButton>
          </>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => goStep(0)}>
            {s.design.noRows}
          </Button>
        )}
      </div>

      <div className="flex items-center gap-1">
        {ui.panImage && !ui.preview && (
          <Button size="sm" variant="primary" onClick={() => setUI({ panImage: false })}>
            {s.design.panDone}
          </Button>
        )}
        {!ui.preview && (
          <>
            <IconButton label={s.design.zoomOut} onClick={() => zoomStep(-1)}>
              <Minus size={16} />
            </IconButton>
            <Tip label={s.design.fit} side="bottom">
              <button type="button" className="h-8 w-14 rounded-lg text-[13px] font-medium tabular-nums text-sub hover:bg-panel" onClick={() => setUI({ zoom: 'fit' })}>
                {ui.zoom === 'fit' ? s.design.fitShort : `${pct(ui.zoom)}%`}
              </button>
            </Tip>
            <IconButton label={s.design.zoomIn} onClick={() => zoomStep(1)}>
              <Plus size={16} />
            </IconButton>
            <Tip label={s.design.shortcuts} side="bottom">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted">
                <Keyboard size={17} />
              </span>
            </Tip>
            <span className="mx-1 h-5 w-px bg-line" />
          </>
        )}
        <Segmented
          size="sm"
          value={ui.preview ? 1 : 0}
          onChange={(v) => setUI(v === 1 ? { preview: true, panImage: false, selected: [] } : { preview: false })}
          options={[
            { value: 0, label: s.design.modeEdit },
            {
              value: 1,
              label: (
                <>
                  <Eye size={14} /> {s.design.modePreview}
                </>
              ),
            },
          ]}
        />
      </div>
    </div>
  )
}

/** the finished tag(s) for the chosen person, without guides or placeholders */
function DesignPreview() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const setUI = useStore((st) => st.setUI)
  const faces = project.faces.slice(0, faceCount(project.spec))
  const row = project.data.rows[ui.previewRow] ?? null
  const { width: W, height: H } = project.spec
  const width = Math.min(faces.length > 1 ? 380 : 520, (faces.length > 1 ? 380 : 520) * (W >= H ? 1 : W / H) * 1.2)
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 overflow-auto bg-work p-8">
      <div className="flex flex-wrap items-start justify-center gap-10">
        {faces.map((f, i) => (
          <figure key={f.id} className="flex flex-col items-center gap-3">
            <button type="button" onClick={() => setUI({ preview: false, faceIndex: i })} className="rounded-sm shadow-[0_6px_24px_rgba(0,0,0,0.14)] transition-transform hover:scale-[1.01]">
              <FaceCanvas face={f} project={project} row={row} width={width} />
            </button>
            <figcaption className="text-[13px] font-medium text-sub">{f.name}</figcaption>
          </figure>
        ))}
      </div>
      <p className="text-[13px] text-muted">{s.design.previewNote}</p>
    </div>
  )
}

// ---- shared actions ---------------------------------------------------------------

export function duplicateSelected(otherFace = false) {
  const st = useStore.getState()
  const face = currentFace(st)
  const els = face.elements.filter((e) => st.ui.selected.includes(e.id))
  if (!els.length) return
  const copies = els.map((e) => ({ ...structuredClone(e), id: uid(), x: otherFace ? e.x : e.x + 2, y: otherFace ? e.y : e.y + 2 }))
  const targetIdx = otherFace ? (st.ui.faceIndex === 0 ? 1 : 0) : st.ui.faceIndex
  st.mutate((p) => void p.faces[targetIdx]?.elements.push(...copies))
  if (!otherFace) st.setUI({ selected: copies.map((c) => c.id) })
  else st.setUI({ notice: s.design.copiedToOther })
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
    if (st.ui.preview) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return deleteSelected()
    }
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      return duplicateSelected()
    }
    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      return st.setUI({ selected: currentFace(st).elements.filter((x) => !x.locked).map((x) => x.id) })
    }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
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
