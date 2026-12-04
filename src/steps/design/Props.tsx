import { useMemo, useState, type ReactNode } from 'react'
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowRightLeft,
  BringToFront,
  ChevronDown,
  ChevronUp,
  Copy,
  Crop,
  Image as ImageIcon,
  ImageUp,
  Lock,
  LockOpen,
  MousePointerClick,
  QrCode,
  RotateCcw,
  SendToBack,
  Square,
  SquareUser,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import { createFont, type Font } from '../../lib/fontkitShim'
import { s } from '../../i18n'
import { currentFace, useStore } from '../../store/useStore'
import {
  Button,
  ColorInput,
  Field,
  FilePick,
  Group,
  IconButton,
  NumInput,
  Section,
  Segmented,
  Select,
  Slider,
  Switch,
  TextArea,
  TextInput,
  cx,
  pickFiles,
} from '../../components/ui'
import { PhotoSetup } from '../../components/PhotoSetup'
import type { CondOp, El, ElType, Face, ImageEl, PhotoEl, QrEl, ShapeEl, TextEl } from '../../model/types'
import { availableFamilies, getFont, nearestWeight, WEIGHT_LABELS, missingGlyphs } from '../../lib/fonts'
import { fileToDataUrl, importImageFile } from '../../lib/assets'
import { faceCount } from '../../lib/imposition'
import { fillTemplate } from '../../lib/template'
import { uid } from '../../model/defaults'
import { addImageFile, deleteSelected, duplicateSelected } from './DesignStep'

type Patch<T> = (fn: (el: T) => void, key?: string) => void
type AlignMode = 'l' | 'c' | 'r' | 't' | 'm' | 'b'

export function Props() {
  const face = useStore(currentFace)
  const selectedIds = useStore((st) => st.ui.selected)
  const selected = face.elements.filter((e) => selectedIds.includes(e.id))
  if (!selected.length) return <FaceProps face={face} />
  if (selected.length > 1) return <MultiProps els={selected} face={face} />
  return <ElementProps key={selected[0].id} el={selected[0]} face={face} />
}

function usePatch<T extends El>(face: Face, el: T): Patch<T> {
  return (fn, key) =>
    useStore.getState().mutate(
      (p) => {
        const e = p.faces.find((f) => f.id === face.id)?.elements.find((x) => x.id === el.id)
        if (e) fn(e as T)
      },
      key ? { coalesce: `${el.id}-${key}` } : undefined,
    )
}

const BG_QUICK = ['#ffffff', '#f2f4f6', '#191f28', '#1b3a6b', '#3182f6', '#0a8a4a', '#f5c400', '#e5303f']

function FaceProps({ face }: { face: Face }) {
  const mutate = useStore((st) => st.mutate)
  const patchFace = (fn: (f: Face) => void, key?: string) =>
    mutate((p) => {
      const f = p.faces.find((x) => x.id === face.id)
      if (f) fn(f)
    }, key ? { coalesce: `face-${face.id}-${key}` } : undefined)
  return (
    <>
      <Header icon={<Square size={16} />} title={s.design.faceSettings} />
      <Section>
        <Field label={s.design.faceName}>
          <TextInput value={face.name} onChange={(e) => patchFace((f) => void (f.name = e.target.value), 'name')} />
        </Field>
        <Field label={s.design.bgColor}>
          <div className="mb-2 flex gap-1.5">
            {BG_QUICK.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => patchFace((f) => void (f.background = c))}
                className={cx('h-7 w-7 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]', face.background === c && 'ring-2 ring-accent ring-offset-2')}
                style={{ background: c }}
              />
            ))}
          </div>
          <ColorInput value={face.background} onChange={(v) => patchFace((f) => void (f.background = v ?? '#ffffff'))} />
        </Field>
        <Button
          className="w-full"
          onClick={async () => {
            const [f] = await pickFiles('image/*')
            if (f) void addImageFile(f, true)
          }}
        >
          <ImageUp size={16} /> {s.design.addBgImage}
        </Button>
      </Section>
      <div className="mx-5 mt-2 flex items-start gap-2.5 rounded-xl bg-panel p-3.5 text-[13px] leading-snug text-sub">
        <MousePointerClick size={18} className="mt-0.5 shrink-0 text-muted" />
        {s.design.selectHint}
      </div>
    </>
  )
}

function Header({ icon, title, actions }: { icon: ReactNode; title: ReactNode; actions?: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-line bg-white px-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-panel text-sub">{icon}</span>
      <div className="min-w-0 flex-1 text-[15px] font-semibold">{title}</div>
      {actions && <div className="flex shrink-0">{actions}</div>}
    </div>
  )
}

function MultiProps({ els, face }: { els: El[]; face: Face }) {
  const mutate = useStore((st) => st.mutate)
  const align = (mode: AlignMode) => {
    const minX = Math.min(...els.map((e) => e.x))
    const maxX = Math.max(...els.map((e) => e.x + e.w))
    const minY = Math.min(...els.map((e) => e.y))
    const maxY = Math.max(...els.map((e) => e.y + e.h))
    mutate((p) => {
      for (const e of p.faces.find((f) => f.id === face.id)!.elements) {
        if (!els.some((x) => x.id === e.id)) continue
        if (mode === 'l') e.x = minX
        if (mode === 'r') e.x = maxX - e.w
        if (mode === 'c') e.x = (minX + maxX) / 2 - e.w / 2
        if (mode === 't') e.y = minY
        if (mode === 'b') e.y = maxY - e.h
        if (mode === 'm') e.y = (minY + maxY) / 2 - e.h / 2
      }
    })
  }
  return (
    <>
      <Header
        icon={<Copy size={16} />}
        title={s.design.multi(els.length)}
        actions={
          <>
            <IconButton label={s.design.duplicate} onClick={() => duplicateSelected()}>
              <Copy size={16} />
            </IconButton>
            <IconButton label={s.design.deleteEl} tone="danger" onClick={deleteSelected}>
              <Trash2 size={16} />
            </IconButton>
          </>
        }
      />
      <Section title={s.design.alignEach}>
        <AlignButtons onAlign={align} />
      </Section>
    </>
  )
}

function AlignButtons({ onAlign }: { onAlign: (m: AlignMode) => void }) {
  const b: [AlignMode, string, ReactNode][] = [
    ['l', s.design.alignLeft, <AlignHorizontalJustifyStart key="l" size={17} />],
    ['c', s.design.alignCenterH, <AlignHorizontalJustifyCenter key="c" size={17} />],
    ['r', s.design.alignRight, <AlignHorizontalJustifyEnd key="r" size={17} />],
    ['t', s.design.alignTop, <AlignVerticalJustifyStart key="t" size={17} />],
    ['m', s.design.alignMiddle, <AlignVerticalJustifyCenter key="m" size={17} />],
    ['b', s.design.alignBottom, <AlignVerticalJustifyEnd key="b" size={17} />],
  ]
  return (
    <div className="flex justify-between rounded-[10px] bg-panel p-0.5">
      {b.map(([m, label, icon]) => (
        <IconButton key={m} label={label} size={34} onClick={() => onAlign(m)} className="hover:bg-white">
          {icon}
        </IconButton>
      ))}
    </div>
  )
}

const TYPE_ICON: Record<ElType, ReactNode> = {
  text: <Type size={16} />,
  shape: <Square size={16} />,
  image: <ImageIcon size={16} />,
  photo: <SquareUser size={16} />,
  qr: <QrCode size={16} />,
}

function ElementProps({ el, face }: { el: El; face: Face }) {
  const patch = usePatch(face, el)
  const project = useStore((st) => st.project)
  const two = faceCount(project.spec) === 2
  const { width: W, height: H } = project.spec

  const align = (m: AlignMode) =>
    patch((e) => {
      if (m === 'l') e.x = 0
      if (m === 'c') e.x = (W - e.w) / 2
      if (m === 'r') e.x = W - e.w
      if (m === 't') e.y = 0
      if (m === 'm') e.y = (H - e.h) / 2
      if (m === 'b') e.y = H - e.h
    })
  const order = (dir: 'front' | 'back' | 'up' | 'down') =>
    useStore.getState().mutate((p) => {
      const els = p.faces.find((f) => f.id === face.id)!.elements
      const i = els.findIndex((x) => x.id === el.id)
      const [x] = els.splice(i, 1)
      const to = dir === 'front' ? els.length : dir === 'back' ? 0 : dir === 'up' ? Math.min(els.length, i + 1) : Math.max(0, i - 1)
      els.splice(to, 0, x)
    })

  return (
    <>
      <Header
        icon={TYPE_ICON[el.type]}
        title={
          <input
            className="w-full rounded-md bg-transparent px-1 py-0.5 outline-none hover:bg-panel focus:bg-panel"
            value={el.name}
            aria-label={s.design.name}
            onChange={(e) => patch((x) => void (x.name = e.target.value), 'name')}
          />
        }
        actions={
          <>
            <IconButton label={s.design.duplicate} onClick={() => duplicateSelected()}>
              <Copy size={16} />
            </IconButton>
            {two && (
              <IconButton label={s.design.copyToOther} onClick={() => duplicateSelected(true)}>
                <ArrowRightLeft size={16} />
              </IconButton>
            )}
            <IconButton label={el.locked ? s.design.unlock : s.design.lock} active={el.locked} onClick={() => patch((e) => void (e.locked = !e.locked))}>
              {el.locked ? <Lock size={16} /> : <LockOpen size={16} />}
            </IconButton>
            <IconButton label={s.design.deleteEl} tone="danger" onClick={deleteSelected}>
              <Trash2 size={16} />
            </IconButton>
          </>
        }
      />

      {el.type === 'text' && <TextProps el={el} patch={patch as Patch<TextEl>} />}
      {el.type === 'shape' && <ShapeProps el={el} patch={patch as Patch<ShapeEl>} />}
      {el.type === 'image' && <ImageProps el={el} patch={patch as Patch<ImageEl>} />}
      {el.type === 'photo' && <PhotoProps el={el} patch={patch as Patch<PhotoEl>} />}
      {el.type === 'qr' && <QrProps el={el} patch={patch as Patch<QrEl>} />}

      <Group title={s.design.position} open>
        <AlignButtons onAlign={align} />
        <div className="grid grid-cols-2 gap-2">
          <NumInput prefix="X" value={el.x} step={0.5} unit="mm" onChange={(v) => patch((e) => void (e.x = v), 'x')} />
          <NumInput prefix="Y" value={el.y} step={0.5} unit="mm" onChange={(v) => patch((e) => void (e.y = v), 'y')} />
          <NumInput prefix={s.design.wShort} value={el.w} step={0.5} min={0.2} unit="mm" onChange={(v) => patch((e) => void (e.w = v), 'w')} />
          <NumInput prefix={s.design.hShort} value={el.h} step={0.5} min={0.2} unit="mm" onChange={(v) => patch((e) => void (e.h = v), 'h')} />
          <NumInput prefix="↻" value={el.rotation} step={1} unit="°" precision={1} onChange={(v) => patch((e) => void (e.rotation = ((v % 360) + 360) % 360), 'rot')} />
          <NumInput prefix="α" value={Math.round(el.opacity * 100)} min={0} max={100} step={5} unit="%" onChange={(v) => patch((e) => void (e.opacity = v / 100), 'op')} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-sub">{s.design.order}</span>
          <div className="flex">
            <IconButton label={s.design.toFront} onClick={() => order('front')}>
              <BringToFront size={16} />
            </IconButton>
            <IconButton label={s.design.forward} onClick={() => order('up')}>
              <ChevronUp size={16} />
            </IconButton>
            <IconButton label={s.design.backward} onClick={() => order('down')}>
              <ChevronDown size={16} />
            </IconButton>
            <IconButton label={s.design.toBack} onClick={() => order('back')}>
              <SendToBack size={16} />
            </IconButton>
          </div>
        </div>
      </Group>

      <ConditionProps el={el} patch={patch} />
    </>
  )
}

function ColumnChips({ onPick }: { onPick: (c: string) => void }) {
  const cols = useStore((st) => st.project.data.columns)
  if (!cols.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {cols.map((c) => (
        <button
          type="button"
          key={c}
          className="h-7 rounded-full bg-panel px-2.5 text-[12px] font-medium text-sub hover:bg-accent-soft hover:text-accent"
          onClick={() => onPick(c)}
        >
          + {c}
        </button>
      ))}
    </div>
  )
}

function TextProps({ el, patch }: { el: TextEl; patch: Patch<TextEl> }) {
  const project = useStore((st) => st.project)
  const previewRow = useStore((st) => st.ui.previewRow)
  const row = project.data.rows[previewRow] ?? null
  const cols = project.data.columns
  const families = availableFamilies(project.customFonts)
  const fam = families.find((f) => f.family === el.fontFamily) ?? families[0]
  const font = getFont(el.fontFamily, el.fontWeight, project.customFonts)
  const missing = font && row ? missingGlyphs(font, fillTemplate(el.text, row)) : []
  const linked = /^\{([^{}]+)\}$/.exec(el.text.trim())?.[1] ?? ''
  const [mode, setMode] = useState<'list' | 'free'>(linked && cols.length ? 'list' : 'free')
  const [fontMsg, setFontMsg] = useState<string | null>(null)

  const uploadFont = async (file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer())
      const fk = createFont(buf) as Font & { 'OS/2'?: { usWeightClass?: number } }
      const family = (fk.familyName || file.name.replace(/\.[^.]+$/, '')).trim()
      const weight = Math.round((fk['OS/2']?.usWeightClass ?? 400) / 100) * 100 || 400
      const dataUrl = await fileToDataUrl(file)
      useStore.getState().mutate((p) => {
        p.customFonts = p.customFonts.filter((c) => !(c.family === family && c.weight === weight))
        p.customFonts.push({ id: uid(), family, weight, dataUrl })
      })
      patch((e) => {
        e.fontFamily = family
        e.fontWeight = weight
      })
      setFontMsg(s.design.fontUploaded(family))
    } catch {
      setFontMsg(s.design.fontFailed)
    }
  }

  return (
    <>
      <Section title={s.design.content}>
        {cols.length > 0 && (
          <Segmented
            className="w-full"
            value={mode}
            onChange={(v) => {
              setMode(v)
              if (v === 'list' && !linked) patch((e) => void (e.text = `{${cols[0]}}`))
            }}
            options={[
              { value: 'list', label: s.design.fromListShort },
              { value: 'free', label: s.design.typeIt },
            ]}
          />
        )}
        {mode === 'list' && cols.length > 0 ? (
          <Select
            value={linked && cols.includes(linked) ? linked : ''}
            onChange={(v) => v && patch((e) => void (e.text = `{${v}}`))}
            options={[...(linked && cols.includes(linked) ? [] : [{ value: '', label: s.design.pickColumn }]), ...cols.map((c) => ({ value: c, label: c }))]}
          />
        ) : (
          <>
            <TextArea id="text-content" className="h-20" value={el.text} onChange={(e) => patch((x) => void (x.text = e.target.value), 'text')} />
            {cols.length > 0 && (
              <Field label={s.design.insertColumn} info={s.design.contentHint}>
                <ColumnChips onPick={(c) => patch((x) => void (x.text = x.text + `{${c}}`))} />
              </Field>
            )}
          </>
        )}
      </Section>

      <Section title={s.design.textStyle} className="border-t border-line">
        <Select
          value={fam.family}
          onChange={(v) =>
            patch((e) => {
              e.fontFamily = v
              e.fontWeight = nearestWeight(families.find((f) => f.family === v), e.fontWeight)
            })
          }
          options={families.map((f) => ({ value: f.family, label: f.label }))}
        />
        <div className="grid grid-cols-[1fr_96px] gap-2">
          <Select
            value={nearestWeight(fam, el.fontWeight)}
            onChange={(v) => patch((e) => void (e.fontWeight = v))}
            options={fam.weights.map((w) => ({ value: w, label: WEIGHT_LABELS[w] ?? String(w) }))}
          />
          <NumInput value={el.fontSize} min={3} max={300} step={0.5} unit="pt" onChange={(v) => patch((e) => void (e.fontSize = v), 'fs')} />
        </div>
        <ColorInput value={el.color} onChange={(v) => patch((e) => void (e.color = v ?? '#000000'), 'color')} />
        <div className="grid grid-cols-2 gap-2">
          <Segmented
            value={el.align}
            onChange={(v) => patch((e) => void (e.align = v))}
            options={[
              { value: 'left', label: <AlignLeft size={16} />, title: s.design.hLeft },
              { value: 'center', label: <AlignCenter size={16} />, title: s.design.hCenter },
              { value: 'right', label: <AlignRight size={16} />, title: s.design.hRight },
            ]}
          />
          <Segmented
            value={el.valign}
            onChange={(v) => patch((e) => void (e.valign = v))}
            options={[
              { value: 'top', label: <AlignVerticalJustifyStart size={16} />, title: s.design.vTop },
              { value: 'middle', label: <AlignVerticalJustifyCenter size={16} />, title: s.design.vMiddle },
              { value: 'bottom', label: <AlignVerticalJustifyEnd size={16} />, title: s.design.vBottom },
            ]}
          />
        </div>
        <Switch checked={el.autoShrink} onChange={(v) => patch((e) => void (e.autoShrink = v))} label={s.design.autoShrink} info={s.design.autoShrinkHint} />
        {missing.length > 0 && <p className="rounded-lg bg-danger-soft px-3 py-2 text-[12px] text-danger">{s.design.missingGlyphs(missing.join(' '))}</p>}
      </Section>

      <Group title={s.design.textMore}>
        <div className="grid grid-cols-2 gap-2">
          <Field label={s.design.tracking}>
            <NumInput value={el.tracking} step={10} min={-200} max={1000} precision={0} onChange={(v) => patch((e) => void (e.tracking = v), 'tr')} />
          </Field>
          <Field label={s.design.lineHeight}>
            <NumInput value={el.lineHeight} step={0.05} min={0.6} max={3} onChange={(v) => patch((e) => void (e.lineHeight = v), 'lh')} />
          </Field>
          <Field label={s.design.wrap}>
            <Select
              value={el.wrap}
              onChange={(v) => patch((e) => void (e.wrap = v))}
              options={[
                { value: 'none', label: s.design.wrapNone },
                { value: 'word', label: s.design.wrapWord },
                { value: 'char', label: s.design.wrapChar },
              ]}
            />
          </Field>
          <Field label={s.design.maxLines} info={s.design.maxLinesHint}>
            <NumInput value={el.maxLines} step={1} min={0} max={20} precision={0} onChange={(v) => patch((e) => void (e.maxLines = v), 'ml')} />
          </Field>
          {el.autoShrink && (
            <Field label={s.design.minSize}>
              <NumInput value={el.minFontSize} min={3} max={el.fontSize} step={0.5} unit="pt" onChange={(v) => patch((e) => void (e.minFontSize = v), 'min')} />
            </Field>
          )}
        </div>
        <div>
          <FilePick size="sm" accept=".ttf,.otf" onFiles={([f]) => uploadFont(f)} className="w-full">
            <Upload size={15} /> {s.design.uploadFont}
          </FilePick>
          <p className="mt-1.5 text-[12px] text-muted">{fontMsg ?? s.design.fontLicense}</p>
        </div>
      </Group>
    </>
  )
}

function ShapeProps({ el, patch }: { el: ShapeEl; patch: Patch<ShapeEl> }) {
  return (
    <Section title={s.design.shapeStyle}>
      <Segmented
        className="w-full"
        value={el.shape}
        onChange={(v) => patch((e) => void (e.shape = v))}
        options={[
          { value: 'rect', label: s.design.shape },
          { value: 'ellipse', label: s.design.ellipse },
        ]}
      />
      <Field label={s.design.fill}>
        <ColorInput allowNone value={el.fill} onChange={(v) => patch((e) => void (e.fill = v), 'fill')} />
      </Field>
      {el.shape === 'rect' && (
        <Slider
          label={s.design.radius}
          min={0}
          max={Math.max(1, Math.round(Math.min(el.w, el.h) / 2))}
          step={0.5}
          value={el.radius}
          format={(v) => `${v}mm`}
          onChange={(v) => patch((e) => void (e.radius = v), 'radius')}
        />
      )}
      <div className="grid grid-cols-[1fr_96px] gap-2">
        <Field label={s.design.stroke}>
          <ColorInput allowNone value={el.stroke} onChange={(v) => patch((e) => void (e.stroke = v), 'stroke')} />
        </Field>
        <Field label={s.design.strokeWidth}>
          <NumInput value={el.strokeWidth} min={0} max={10} step={0.1} unit="mm" onChange={(v) => patch((e) => void (e.strokeWidth = v), 'sw')} />
        </Field>
      </div>
    </Section>
  )
}

function ImageProps({ el, patch }: { el: ImageEl; patch: Patch<ImageEl> }) {
  const panImage = useStore((st) => st.ui.panImage)
  const setUI = useStore((st) => st.setUI)
  const adj = (k: keyof ImageEl['adjust'], label: string, min: number, max: number) => (
    <Slider label={label} min={min} max={max} value={el.adjust[k]} onChange={(v) => patch((e) => void (e.adjust[k] = v), k)} />
  )
  const changed = Object.values(el.adjust).filter((v) => v !== 0).length
  return (
    <>
      <Section title={s.design.imageStyle}>
        <div className="grid grid-cols-2 gap-2">
          <FilePick
            size="sm"
            accept="image/*"
            onFiles={async ([f]) => {
              const asset = await importImageFile(f)
              useStore.getState().mutate((p) => void (p.assets[asset.id] = asset))
              patch((e) => {
                e.assetId = asset.id
                e.offsetX = 0
                e.offsetY = 0
                e.zoom = 1
                // keep the frame's width, follow the new picture's proportions
                e.h = Math.round(((e.w * asset.height) / asset.width) * 100) / 100
              })
            }}
          >
            <ImageUp size={15} /> {el.assetId ? s.design.replaceImage : s.design.chooseImage}
          </FilePick>
          <Button size="sm" active={panImage} onClick={() => setUI({ panImage: !panImage })}>
            <Crop size={15} /> {panImage ? s.design.panDone : s.design.panMode}
          </Button>
        </div>
        <Slider label={s.design.zoom} min={0.5} max={4} step={0.01} value={el.zoom} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => patch((e) => void (e.zoom = v), 'zoom')} />
        <Slider
          label={s.design.radius}
          min={0}
          max={Math.max(1, Math.round(Math.min(el.w, el.h) / 2))}
          step={0.5}
          value={el.radius}
          format={(v) => `${v}mm`}
          onChange={(v) => patch((e) => void (e.radius = v), 'radius')}
        />
        <Segmented
          className="w-full"
          value={el.fit}
          onChange={(v) => patch((e) => void (e.fit = v))}
          options={[
            { value: 'cover', label: s.design.cover, title: s.design.coverHint },
            { value: 'contain', label: s.design.contain, title: s.design.containHint },
          ]}
        />
        {(el.zoom !== 1 || !!el.offsetX || !!el.offsetY) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              patch((e) => {
                e.offsetX = 0
                e.offsetY = 0
                e.zoom = 1
              })
            }
          >
            <RotateCcw size={14} /> {s.design.offsetReset}
          </Button>
        )}
      </Section>
      <Group title={changed ? `${s.design.adjust} · ${changed}` : s.design.adjust} open>
        {adj('brightness', s.design.brightness, -100, 100)}
        {adj('contrast', s.design.contrast, -100, 100)}
        {adj('saturation', s.design.saturation, -100, 100)}
        {adj('blur', s.design.blur, 0, 100)}
      </Group>
    </>
  )
}

function PhotoProps({ el, patch }: { el: PhotoEl; patch: Patch<PhotoEl> }) {
  return (
    <>
      <Section title={s.design.photoSource} info={s.design.photoInfo}>
        <PhotoSetup />
      </Section>
      <Section title={s.design.imageStyle} className="border-t border-line">
        <Segmented
          className="w-full"
          value={el.fit}
          onChange={(v) => patch((e) => void (e.fit = v))}
          options={[
            { value: 'cover', label: s.design.cover, title: s.design.coverHint },
            { value: 'contain', label: s.design.contain, title: s.design.containHint },
          ]}
        />
        <Slider
          label={s.design.radius}
          min={0}
          max={Math.max(1, Math.round(Math.min(el.w, el.h) / 2))}
          step={0.5}
          value={el.radius}
          format={(v) => `${v}mm`}
          onChange={(v) => patch((e) => void (e.radius = v), 'radius')}
        />
      </Section>
    </>
  )
}

function QrProps({ el, patch }: { el: QrEl; patch: Patch<QrEl> }) {
  return (
    <Section title={s.design.qrContent} info={s.design.qrHint}>
      <TextArea
        id="qr-content"
        className="h-16 text-[13px]"
        placeholder={s.design.qrPlaceholder}
        value={el.text}
        onChange={(e) => patch((x) => void (x.text = e.target.value), 'text')}
      />
      <ColumnChips onPick={(c) => patch((x) => void (x.text = x.text + `{${c}}`))} />
      <div className="grid grid-cols-2 gap-2">
        <Field label={s.design.color}>
          <ColorInput value={el.color} onChange={(v) => patch((e) => void (e.color = v ?? '#000000'), 'color')} />
        </Field>
        <Field label={s.design.qrBg}>
          <ColorInput allowNone value={el.background} onChange={(v) => patch((e) => void (e.background = v), 'bg')} />
        </Field>
      </div>
    </Section>
  )
}

function ConditionProps({ el, patch }: { el: El; patch: Patch<El> }) {
  const data = useStore((st) => st.project.data)
  const c = el.condition
  const values = useMemo(() => (c?.column ? [...new Set(data.rows.map((r) => r[c.column]).filter(Boolean))].slice(0, 50) : []), [data.rows, c?.column])
  const ops: { value: CondOp; label: string }[] = [
    { value: 'eq', label: s.design.opEq },
    { value: 'neq', label: s.design.opNeq },
    { value: 'contains', label: s.design.opContains },
    { value: 'empty', label: s.design.opEmpty },
    { value: 'notEmpty', label: s.design.opNotEmpty },
  ]
  if (!data.columns.length && !c) return null
  return (
    <Group title={c ? `${s.design.condition} · ${s.design.on}` : s.design.condition} info={s.design.conditionHint} open={!!c}>
      <Switch
        checked={!!c}
        onChange={(v) => patch((e) => void (e.condition = v ? { column: data.columns[0] ?? '', op: 'eq', value: '' } : null))}
        label={s.design.conditionOn}
      />
      {c && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Select
              value={c.column}
              onChange={(v) => patch((e) => void (e.condition!.column = v))}
              options={(data.columns.includes(c.column) || !c.column ? data.columns : [c.column, ...data.columns]).map((x) => ({ value: x, label: x }))}
            />
            <Select value={c.op} onChange={(v) => patch((e) => void (e.condition!.op = v))} options={ops} />
          </div>
          {(c.op === 'eq' || c.op === 'neq' || c.op === 'contains') && (
            <>
              <TextInput list={`vals-${el.id}`} placeholder={s.design.value} value={c.value} onChange={(e) => patch((x) => void (x.condition!.value = e.target.value), 'cond')} />
              <datalist id={`vals-${el.id}`}>
                {values.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </>
          )}
        </>
      )}
    </Group>
  )
}
