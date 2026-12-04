import { useMemo, useState } from 'react'
import { s } from '../../i18n'
import { currentFace, useStore } from '../../store/useStore'
import { Button, FilePick, Select, cx } from '../../components/ui'
import { newElement, uid } from '../../model/defaults'
import type { El, ElType, ImageEl } from '../../model/types'
import { importImageFile } from '../../lib/assets'
import { faceCount } from '../../lib/imposition'
import { useKey, usePreload } from '../../lib/hooks'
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
      <aside className="flex w-60 shrink-0 flex-col border-r border-line">
        <AddTools />
        <Layers />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Toolbar />
        <div className="min-h-0 flex-1">
          <EditorCanvas />
        </div>
        <div className="border-t border-line px-3 py-1.5 text-[11px] text-muted">{s.design.shortcuts}</div>
      </div>
      <aside className="w-80 shrink-0 overflow-auto border-l border-line">
        <Props />
      </aside>
    </div>
  )
}

export function addElement(el: El, atBottom = false) {
  const { mutate, setUI } = useStore.getState()
  const face = currentFace(useStore.getState())
  mutate((p) => {
    const f = p.faces.find((x) => x.id === face.id)!
    if (atBottom) f.elements.unshift(el)
    else f.elements.push(el)
  })
  setUI({ selected: [el.id], panImage: false })
}

function AddTools() {
  const spec = useStore((st) => st.project.spec)
  const add = (t: ElType) => addElement(newElement(t, spec.width, spec.height))
  const addImage = async (files: File[], background: boolean) => {
    const asset = await importImageFile(files[0])
    const { mutate } = useStore.getState()
    mutate((p) => void (p.assets[asset.id] = asset))
    const el = newElement('image', spec.width, spec.height) as ImageEl
    el.assetId = asset.id
    if (background) {
      const b = spec.bleed
      Object.assign(el, { x: -b, y: -b, w: spec.width + 2 * b, h: spec.height + 2 * b, name: s.design.bgImage })
    } else {
      const k = Math.min((spec.width * 0.5) / asset.width, (spec.height * 0.5) / asset.height)
      el.w = Math.round(asset.width * k * 10) / 10
      el.h = Math.round(asset.height * k * 10) / 10
      el.x = (spec.width - el.w) / 2
      el.y = (spec.height - el.h) / 2
      el.fit = 'contain'
      el.name = asset.name.replace(/\.[^.]+$/, '')
    }
    addElement(el, background)
  }
  return (
    <div className="border-b border-line p-3">
      <div className="mb-2 text-xs font-semibold">{s.design.add}</div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button size="sm" onClick={() => add('text')}>
          <span className="font-serif font-bold">T</span> {s.design.text}
        </Button>
        <Button size="sm" onClick={() => add('shape')}>
          ▭ {s.design.shape}
        </Button>
        <FilePick size="sm" accept="image/*" onFiles={(f) => addImage(f, true)}>
          ▣ {s.design.bgImage}
        </FilePick>
        <FilePick size="sm" accept="image/*" onFiles={(f) => addImage(f, false)}>
          ◪ {s.design.image}
        </FilePick>
        <Button size="sm" onClick={() => add('photo')}>
          ☺ {s.design.photo}
        </Button>
        <Button size="sm" onClick={() => add('qr')}>
          ▦ {s.design.qr}
        </Button>
      </div>
    </div>
  )
}

const TYPE_MARK: Record<ElType, string> = { text: 'T', shape: '▭', image: '▣', photo: '☺', qr: '▦' }

function Layers() {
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
  return (
    <div className="min-h-0 flex-1 overflow-auto p-3">
      <div className="mb-2 text-xs font-semibold">{s.design.layers}</div>
      {!list.length && <p className="text-xs text-muted">{s.design.emptyLayers}</p>}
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
              })
            }
            className={cx(
              'group flex h-8 cursor-pointer items-center gap-2 rounded px-2',
              selected.includes(el.id) ? 'bg-accent-soft text-accent' : 'hover:bg-panel',
              el.hidden && 'opacity-50',
            )}
          >
            <span className="w-4 text-center text-xs text-muted">{TYPE_MARK[el.type]}</span>
            <span className="min-w-0 flex-1 truncate">
              {el.name}
              {el.condition && <span className="ml-1 text-[10px] text-muted">({s.design.condTag})</span>}
            </span>
            <button
              type="button"
              title={el.locked ? s.design.unlock : s.design.lock}
              className={cx('text-xs', el.locked ? 'text-ink' : 'invisible text-muted group-hover:visible')}
              onClick={(e) => (e.stopPropagation(), toggle(el.id, 'locked'))}
            >
              <LockIcon locked={el.locked} />
            </button>
            <button
              type="button"
              title={el.hidden ? s.design.show : s.design.hide}
              className={cx('text-xs', el.hidden ? 'text-ink' : 'invisible text-muted group-hover:visible')}
              onClick={(e) => (e.stopPropagation(), toggle(el.id, 'hidden'))}
            >
              {el.hidden ? '◌' : '●'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Toolbar() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const setUI = useStore((st) => st.setUI)
  const faces = project.faces.slice(0, faceCount(project.spec))
  const rows = project.data.rows
  const firstCols = project.data.columns.slice(0, 2)
  const rowLabel = (i: number) => {
    const r = rows[i]
    return `${i + 1}. ${firstCols.map((c) => r[c]).filter(Boolean).join(' · ')}`
  }
  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-b border-line px-3">
      {faces.length > 1 && (
        <div className="flex rounded border border-line p-0.5">
          {faces.map((f, i) => (
            <button
              type="button"
              key={f.id}
              onClick={() => setUI({ faceIndex: i, selected: [], panImage: false })}
              className={cx('h-7 rounded-sm px-3 text-xs', i === ui.faceIndex ? 'bg-ink text-white' : 'hover:bg-panel')}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <span className="text-xs whitespace-nowrap text-muted">{s.design.previewRow}</span>
        {rows.length ? (
          <>
            <Button size="sm" variant="ghost" disabled={ui.previewRow <= 0} onClick={() => setUI({ previewRow: ui.previewRow - 1 })}>
              ◀
            </Button>
            <Select
              className="w-56"
              value={Math.min(ui.previewRow, rows.length - 1)}
              onChange={(v) => setUI({ previewRow: v })}
              options={rows.slice(0, 2000).map((_, i) => ({ value: i, label: rowLabel(i) }))}
            />
            <Button size="sm" variant="ghost" disabled={ui.previewRow >= rows.length - 1} onClick={() => setUI({ previewRow: ui.previewRow + 1 })}>
              ▶
            </Button>
          </>
        ) : (
          <span className="text-xs text-muted">{s.design.noRows}</span>
        )}
      </div>
      <div className="ml-auto flex items-center gap-1">
        {ui.panImage && (
          <Button size="sm" variant="primary" onClick={() => setUI({ panImage: false })}>
            {s.design.panDone}
          </Button>
        )}
        <Select
          className="w-28"
          value={ui.zoom === 'fit' ? 'fit' : String(ui.zoom)}
          onChange={(v) => setUI({ zoom: v === 'fit' ? 'fit' : Number(v) })}
          options={[
            { value: 'fit', label: s.design.fit },
            ...[2, 3, 4, 6, 8, 12].map((z) => ({ value: String(z), label: `${Math.round((z / 3.78) * 100)}%` })),
          ]}
        />
      </div>
    </div>
  )
}

export function duplicateSelected(otherFace = false) {
  const st = useStore.getState()
  const face = currentFace(st)
  const els = face.elements.filter((e) => st.ui.selected.includes(e.id))
  if (!els.length) return
  const copies = els.map((e) => ({ ...structuredClone(e), id: uid(), x: otherFace ? e.x : e.x + 2, y: otherFace ? e.y : e.y + 2 }))
  const targetIdx = otherFace ? (st.ui.faceIndex === 0 ? 1 : 0) : st.ui.faceIndex
  st.mutate((p) => void p.faces[targetIdx]?.elements.push(...copies))
  if (!otherFace) st.setUI({ selected: copies.map((c) => c.id) })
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
    if (e.key === 'Escape') return st.setUI(st.ui.panImage ? { panImage: false } : { selected: [] })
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

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg width="11" height="12" viewBox="0 0 11 12" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <rect x="1" y="5.5" width="9" height="6" rx="1" />
      <path d={locked ? 'M3 5.5V3.5a2.5 2.5 0 0 1 5 0v2' : 'M3 5.5V3.5a2.5 2.5 0 0 1 5 0'} />
    </svg>
  )
}
