import { useMemo, useState } from 'react'
import { createFont, type Font } from '../../lib/fontkitShim'
import { s } from '../../i18n'
import { currentFace, useStore } from '../../store/useStore'
import { Button, Check, ColorInput, Field, FilePick, NumInput, Section, Segmented, Select, Slider, TextInput, cx } from '../../components/ui'
import type { CondOp, El, Face, ImageEl, PhotoEl, QrEl, ShapeEl, TextEl } from '../../model/types'
import { availableFamilies, getFont, nearestWeight, WEIGHT_LABELS, missingGlyphs } from '../../lib/fonts'
import { fileToDataUrl, importImageFile } from '../../lib/assets'
import { faceCount } from '../../lib/imposition'
import { fillTemplate } from '../../lib/template'
import { uid } from '../../model/defaults'
import { addElement, deleteSelected, duplicateSelected } from './DesignStep'
import { newElement } from '../../model/defaults'

type Patch<T> = (fn: (el: T) => void, key?: string) => void

export function Props() {
  const face = useStore(currentFace)
  const selectedIds = useStore((st) => st.ui.selected)
  const selected = face.elements.filter((e) => selectedIds.includes(e.id))
  if (!selected.length) return <FaceProps face={face} />
  if (selected.length > 1) return <MultiProps els={selected} face={face} />
  return <ElementProps el={selected[0]} face={face} />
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

function FaceProps({ face }: { face: Face }) {
  const mutate = useStore((st) => st.mutate)
  const spec = useStore((st) => st.project.spec)
  const patchFace = (fn: (f: Face) => void, key?: string) =>
    mutate((p) => {
      const f = p.faces.find((x) => x.id === face.id)
      if (f) fn(f)
    }, key ? { coalesce: `face-${face.id}-${key}` } : undefined)
  return (
    <>
      <Section title={s.design.background}>
        <Field label={s.design.faceName}>
          <TextInput value={face.name} onChange={(e) => patchFace((f) => void (f.name = e.target.value), 'name')} />
        </Field>
        <Field label={s.design.bgColor}>
          <ColorInput value={face.background} onChange={(v) => patchFace((f) => void (f.background = v ?? '#ffffff'))} />
        </Field>
        <FilePick
          size="sm"
          accept="image/*"
          onFiles={async ([file]) => {
            const asset = await importImageFile(file)
            mutate((p) => void (p.assets[asset.id] = asset))
            const el = newElement('image', spec.width, spec.height) as ImageEl
            const b = spec.bleed
            Object.assign(el, { assetId: asset.id, x: -b, y: -b, w: spec.width + 2 * b, h: spec.height + 2 * b, name: s.design.bgImage })
            addElement(el, true)
          }}
        >
          {s.design.addBgImage}
        </FilePick>
      </Section>
      <Section>
        <p className="text-[11px] leading-snug text-muted">{s.design.shortcuts}</p>
      </Section>
    </>
  )
}

function MultiProps({ els, face }: { els: El[]; face: Face }) {
  const mutate = useStore((st) => st.mutate)
  const align = (mode: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => {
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
      <Section title={s.design.multi(els.length)}>
        <AlignButtons onAlign={align} />
        <div className="flex gap-2">
          <Button size="sm" onClick={() => duplicateSelected()}>
            {s.design.duplicate}
          </Button>
          <Button size="sm" variant="danger" onClick={deleteSelected}>
            {s.design.deleteEl}
          </Button>
        </div>
      </Section>
    </>
  )
}

function AlignButtons({ onAlign }: { onAlign: (m: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void }) {
  const b: ['l' | 'c' | 'r' | 't' | 'm' | 'b', string][] = [
    ['l', s.design.alignLeft],
    ['c', s.design.alignCenterH],
    ['r', s.design.alignRight],
    ['t', s.design.alignTop],
    ['m', s.design.alignMiddle],
    ['b', s.design.alignBottom],
  ]
  return (
    <div className="grid grid-cols-3 gap-1">
      {b.map(([m, label]) => (
        <Button key={m} size="sm" onClick={() => onAlign(m)}>
          {label}
        </Button>
      ))}
    </div>
  )
}

function ElementProps({ el, face }: { el: El; face: Face }) {
  const patch = usePatch(face, el)
  const project = useStore((st) => st.project)
  const two = faceCount(project.spec) === 2
  const { width: W, height: H } = project.spec

  const align = (m: 'l' | 'c' | 'r' | 't' | 'm' | 'b') =>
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
      <Section
        title={
          <input
            className="w-full rounded border border-transparent px-1 py-0.5 font-semibold hover:border-line focus:border-accent focus:outline-none"
            value={el.name}
            aria-label={s.design.name}
            onChange={(e) => patch((x) => void (x.name = e.target.value), 'name')}
          />
        }
      >
        {el.type === 'text' && <TextProps el={el} patch={patch as Patch<TextEl>} />}
        {el.type === 'shape' && <ShapeProps el={el} patch={patch as Patch<ShapeEl>} />}
        {el.type === 'image' && <ImageProps el={el} patch={patch as Patch<ImageEl>} />}
        {el.type === 'photo' && <PhotoProps el={el} patch={patch as Patch<PhotoEl>} />}
        {el.type === 'qr' && <QrProps el={el} patch={patch as Patch<QrEl>} />}
      </Section>

      <Section title={s.design.position}>
        <div className="grid grid-cols-2 gap-2">
          <Field label={s.design.x}>
            <NumInput value={el.x} step={0.5} unit="mm" onChange={(v) => patch((e) => void (e.x = v), 'x')} />
          </Field>
          <Field label={s.design.y}>
            <NumInput value={el.y} step={0.5} unit="mm" onChange={(v) => patch((e) => void (e.y = v), 'y')} />
          </Field>
          <Field label={s.design.w}>
            <NumInput value={el.w} step={0.5} min={1} unit="mm" onChange={(v) => patch((e) => void (e.w = v), 'w')} />
          </Field>
          <Field label={s.design.h}>
            <NumInput value={el.h} step={0.5} min={1} unit="mm" onChange={(v) => patch((e) => void (e.h = v), 'h')} />
          </Field>
          <Field label={s.design.rotation}>
            <NumInput value={el.rotation} step={1} unit="°" precision={1} onChange={(v) => patch((e) => void (e.rotation = ((v % 360) + 360) % 360), 'rot')} />
          </Field>
          <Field label={s.design.opacity}>
            <NumInput value={Math.round(el.opacity * 100)} min={0} max={100} step={5} unit="%" onChange={(v) => patch((e) => void (e.opacity = v / 100), 'op')} />
          </Field>
        </div>
        <AlignButtons onAlign={align} />
        <div className="grid grid-cols-4 gap-1">
          <Button size="sm" onClick={() => order('front')}>{s.design.toFront}</Button>
          <Button size="sm" onClick={() => order('up')}>{s.design.forward}</Button>
          <Button size="sm" onClick={() => order('down')}>{s.design.backward}</Button>
          <Button size="sm" onClick={() => order('back')}>{s.design.toBack}</Button>
        </div>
      </Section>

      <ConditionProps el={el} patch={patch} />

      <Section>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => duplicateSelected()}>
            {s.design.duplicate}
          </Button>
          {two && (
            <Button size="sm" onClick={() => duplicateSelected(true)}>
              {s.design.copyToOther}
            </Button>
          )}
          <Button size="sm" onClick={() => patch((e) => void (e.locked = !e.locked))}>
            {el.locked ? s.design.unlock : s.design.lock}
          </Button>
          <Button size="sm" variant="danger" onClick={deleteSelected}>
            {s.design.deleteEl}
          </Button>
        </div>
      </Section>
    </>
  )
}

function TextProps({ el, patch }: { el: TextEl; patch: Patch<TextEl> }) {
  const project = useStore((st) => st.project)
  const row = project.data.rows[useStore.getState().ui.previewRow] ?? null
  const cols = project.data.columns
  const families = availableFamilies(project.customFonts)
  const fam = families.find((f) => f.family === el.fontFamily) ?? families[0]
  const font = getFont(el.fontFamily, el.fontWeight, project.customFonts)
  const missing = font && row ? missingGlyphs(font, fillTemplate(el.text, row)) : []
  const linked = /^\{([^{}]+)\}$/.exec(el.text.trim())?.[1] ?? ''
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
      <Field label={s.design.linkColumn}>
        <Select
          value={linked && cols.includes(linked) ? linked : ''}
          onChange={(v) => patch((e) => void (e.text = v ? `{${v}}` : e.text.replace(/\{[^{}]+\}/g, '').trim() || s.design.text))}
          options={[{ value: '', label: s.design.fixedText }, ...cols.map((c) => ({ value: c, label: c }))]}
        />
      </Field>
      <Field label={s.design.content} hint={s.design.contentHint}>
        <textarea
          id="text-content"
          className="h-16 w-full rounded border border-line p-2 outline-none focus:border-accent"
          value={el.text}
          onChange={(e) => patch((x) => void (x.text = e.target.value), 'text')}
        />
      </Field>
      {cols.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {cols.map((c) => (
            <button
              type="button"
              key={c}
              className="rounded border border-line px-1.5 py-0.5 text-[11px] hover:border-accent hover:text-accent"
              onClick={() => patch((x) => void (x.text = x.text + `{${c}}`))}
              title={s.design.insertColumn}
            >
              +{c}
            </button>
          ))}
        </div>
      )}
      <Field label={s.design.font}>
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
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={s.design.weight}>
          <Select
            value={nearestWeight(fam, el.fontWeight)}
            onChange={(v) => patch((e) => void (e.fontWeight = v))}
            options={fam.weights.map((w) => ({ value: w, label: WEIGHT_LABELS[w] ?? String(w) }))}
          />
        </Field>
        <Field label={s.design.size}>
          <NumInput value={el.fontSize} min={3} max={300} step={0.5} unit="pt" onChange={(v) => patch((e) => void (e.fontSize = v), 'fs')} />
        </Field>
      </div>
      <Field label={s.design.color}>
        <ColorInput value={el.color} onChange={(v) => patch((e) => void (e.color = v ?? '#000000'), 'color')} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={s.design.align}>
          <Segmented
            className="w-full"
            value={el.align}
            onChange={(v) => patch((e) => void (e.align = v))}
            options={[
              { value: 'left', label: s.design.hLeft },
              { value: 'center', label: s.design.hCenter },
              { value: 'right', label: s.design.hRight },
            ]}
          />
        </Field>
        <Field label={s.design.valign}>
          <Segmented
            className="w-full"
            value={el.valign}
            onChange={(v) => patch((e) => void (e.valign = v))}
            options={[
              { value: 'top', label: s.design.vTop },
              { value: 'middle', label: s.design.vMiddle },
              { value: 'bottom', label: s.design.vBottom },
            ]}
          />
        </Field>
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
        <Field label={s.design.maxLines} hint={s.design.maxLinesHint}>
          <NumInput value={el.maxLines} step={1} min={0} max={20} precision={0} onChange={(v) => patch((e) => void (e.maxLines = v), 'ml')} />
        </Field>
      </div>
      <Check checked={el.autoShrink} onChange={(v) => patch((e) => void (e.autoShrink = v))} label={s.design.autoShrink} hint={s.design.autoShrinkHint} />
      {el.autoShrink && (
        <Field label={s.design.minSize}>
          <NumInput value={el.minFontSize} min={3} max={el.fontSize} step={0.5} unit="pt" onChange={(v) => patch((e) => void (e.minFontSize = v), 'min')} />
        </Field>
      )}
      {missing.length > 0 && <p className="text-xs text-[#b42318]">{s.design.missingGlyphs(missing.join(' '))}</p>}
      <div>
        <FilePick size="sm" variant="ghost" accept=".ttf,.otf" onFiles={([f]) => uploadFont(f)}>
          + {s.design.uploadFont}
        </FilePick>
        {fontMsg && <p className="mt-1 text-[11px] text-muted">{fontMsg}</p>}
        <p className="mt-1 text-[11px] text-muted">{s.design.fontLicense}</p>
      </div>
    </>
  )
}

function ShapeProps({ el, patch }: { el: ShapeEl; patch: Patch<ShapeEl> }) {
  return (
    <>
      <Field label={s.design.shapeKind}>
        <Segmented
          className="w-full"
          value={el.shape}
          onChange={(v) => patch((e) => void (e.shape = v))}
          options={[
            { value: 'rect', label: s.design.shape },
            { value: 'ellipse', label: s.design.ellipse },
          ]}
        />
      </Field>
      <Field label={s.design.fill}>
        <ColorInput allowNone value={el.fill} onChange={(v) => patch((e) => void (e.fill = v), 'fill')} />
      </Field>
      {el.shape === 'rect' && (
        <Slider
          label={s.design.radius}
          min={0}
          max={Math.round(Math.min(el.w, el.h) / 2)}
          step={0.5}
          value={el.radius}
          format={(v) => `${v}mm`}
          onChange={(v) => patch((e) => void (e.radius = v), 'radius')}
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label={s.design.stroke}>
          <ColorInput allowNone value={el.stroke} onChange={(v) => patch((e) => void (e.stroke = v), 'stroke')} />
        </Field>
        <Field label={s.design.strokeWidth}>
          <NumInput value={el.strokeWidth} min={0} max={10} step={0.1} unit="mm" onChange={(v) => patch((e) => void (e.strokeWidth = v), 'sw')} />
        </Field>
      </div>
    </>
  )
}

function ImageProps({ el, patch }: { el: ImageEl; patch: Patch<ImageEl> }) {
  const panImage = useStore((st) => st.ui.panImage)
  const setUI = useStore((st) => st.setUI)
  const adj = (k: keyof ImageEl['adjust'], label: string, min: number, max: number) => (
    <Slider label={label} min={min} max={max} value={el.adjust[k]} onChange={(v) => patch((e) => void (e.adjust[k] = v), k)} />
  )
  return (
    <>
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
          })
        }}
      >
        {el.assetId ? s.design.replaceImage : s.design.chooseImage}
      </FilePick>
      <Field label={s.design.fitMode}>
        <Segmented
          className="w-full"
          value={el.fit}
          onChange={(v) => patch((e) => void (e.fit = v))}
          options={[
            { value: 'cover', label: s.design.cover },
            { value: 'contain', label: s.design.contain },
          ]}
        />
      </Field>
      <Slider label={s.design.zoom} min={0.5} max={4} step={0.01} value={el.zoom} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => patch((e) => void (e.zoom = v), 'zoom')} />
      <div className="flex gap-1.5">
        <Button size="sm" active={panImage} onClick={() => setUI({ panImage: !panImage })}>
          {panImage ? s.design.panDone : s.design.panMode}
        </Button>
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
          {s.design.offsetReset}
        </Button>
      </div>
      <Slider label={s.design.radius} min={0} max={Math.round(Math.min(el.w, el.h) / 2)} step={0.5} value={el.radius} format={(v) => `${v}mm`} onChange={(v) => patch((e) => void (e.radius = v), 'radius')} />
      <div className="pt-1 text-xs font-semibold">{s.design.adjust}</div>
      {adj('brightness', s.design.brightness, -100, 100)}
      {adj('contrast', s.design.contrast, -100, 100)}
      {adj('saturation', s.design.saturation, -100, 100)}
      {adj('blur', s.design.blur, 0, 100)}
    </>
  )
}

function PhotoProps({ el, patch }: { el: PhotoEl; patch: Patch<PhotoEl> }) {
  const col = useStore((st) => st.project.data.photoColumn)
  return (
    <>
      <p className={cx('text-[11px] leading-snug', col ? 'text-muted' : 'text-[#9b2c1f]')}>{col ? s.design.photoInfo : s.design.photoNoColumn}</p>
      <Field label={s.design.fitMode}>
        <Segmented
          className="w-full"
          value={el.fit}
          onChange={(v) => patch((e) => void (e.fit = v))}
          options={[
            { value: 'cover', label: s.design.cover },
            { value: 'contain', label: s.design.contain },
          ]}
        />
      </Field>
      <Slider label={s.design.radius} min={0} max={Math.round(Math.min(el.w, el.h) / 2)} step={0.5} value={el.radius} format={(v) => `${v}mm`} onChange={(v) => patch((e) => void (e.radius = v), 'radius')} />
    </>
  )
}

function QrProps({ el, patch }: { el: QrEl; patch: Patch<QrEl> }) {
  const cols = useStore((st) => st.project.data.columns)
  return (
    <>
      <Field label={s.design.qrContent} hint={s.design.qrHint}>
        <textarea
          className="h-14 w-full rounded border border-line p-2 text-xs outline-none focus:border-accent"
          value={el.text}
          onChange={(e) => patch((x) => void (x.text = e.target.value), 'text')}
        />
      </Field>
      {cols.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {cols.map((c) => (
            <button
              type="button"
              key={c}
              className="rounded border border-line px-1.5 py-0.5 text-[11px] hover:border-accent hover:text-accent"
              onClick={() => patch((x) => void (x.text = x.text + `{${c}}`))}
            >
              +{c}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label={s.design.color}>
          <ColorInput value={el.color} onChange={(v) => patch((e) => void (e.color = v ?? '#000000'), 'color')} />
        </Field>
        <Field label={s.design.qrBg}>
          <ColorInput allowNone value={el.background} onChange={(v) => patch((e) => void (e.background = v), 'bg')} />
        </Field>
      </div>
    </>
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
  return (
    <Section title={s.design.condition}>
      <Check
        checked={!!c}
        onChange={(v) => patch((e) => void (e.condition = v ? { column: data.columns[0] ?? '', op: 'eq', value: '' } : null))}
        label={s.design.conditionOn}
        hint={!c ? s.design.conditionHint : undefined}
      />
      {c && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label={s.design.when}>
              <Select
                value={c.column}
                onChange={(v) => patch((e) => void (e.condition!.column = v))}
                options={(data.columns.includes(c.column) || !c.column ? data.columns : [c.column, ...data.columns]).map((x) => ({ value: x, label: x }))}
              />
            </Field>
            <Field label={' '}>
              <Select value={c.op} onChange={(v) => patch((e) => void (e.condition!.op = v))} options={ops} />
            </Field>
          </div>
          {(c.op === 'eq' || c.op === 'neq' || c.op === 'contains') && (
            <Field label={s.design.value}>
              <TextInput list={`vals-${el.id}`} value={c.value} onChange={(e) => patch((x) => void (x.condition!.value = e.target.value), 'cond')} />
              <datalist id={`vals-${el.id}`}>
                {values.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </Field>
          )}
        </>
      )}
    </Section>
  )
}
