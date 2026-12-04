import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { s } from '../../i18n'
import { currentFace, useStore } from '../../store/useStore'
import type { El, Face } from '../../model/types'
import { drawFace, imageRect, isVisible } from '../../lib/render'
import { useLoadTick } from '../../lib/hooks'
import { faceCount } from '../../lib/imposition'
import { themeColor, useDarkApplied } from '../../lib/theme'
import { copySelected, deleteSelected, duplicateSelected, hasClipboard, pasteClipboard, reorderSelected } from './DesignStep'

type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'rot'

interface Drag {
  kind: 'move' | 'resize' | 'rotate' | 'pan'
  handle?: Handle
  start: { x: number; y: number }
  orig: Record<string, El>
  moved: boolean
}

export const PAD = 16 // mm of workspace shown around the tag

const rad = (d: number) => (d * Math.PI) / 180

/** point in the element's own (unrotated) frame */
function toLocal(el: El, x: number, y: number) {
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  const r = rad(-el.rotation)
  const dx = x - cx
  const dy = y - cy
  return { x: dx * Math.cos(r) - dy * Math.sin(r) + el.w / 2, y: dx * Math.sin(r) + dy * Math.cos(r) + el.h / 2 }
}

function toWorld(el: { x: number; y: number; w: number; h: number; rotation: number }, lx: number, ly: number) {
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  const r = rad(el.rotation)
  const dx = lx - el.w / 2
  const dy = ly - el.h / 2
  return { x: cx + dx * Math.cos(r) - dy * Math.sin(r), y: cy + dx * Math.sin(r) + dy * Math.cos(r) }
}

export function EditorCanvas() {
  const project = useStore((st) => st.project)
  const ui = useStore((st) => st.ui)
  const dark = useDarkApplied()
  const face = useStore(currentFace)
  const { width: W, height: H, bleed } = project.spec
  const row = project.data.rows[ui.previewRow] ?? null
  const tick = useLoadTick()

  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 800, h: 600 })
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] })
  const drag = useRef<Drag | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

  // switching faces: the workspace stays still, only the card softly fades to the other face
  const cardRef = useRef<HTMLDivElement>(null)
  const shownFace = useRef(ui.faceIndex)
  useLayoutEffect(() => {
    if (shownFace.current === ui.faceIndex) return
    shownFace.current = ui.faceIndex
    cardRef.current?.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
  }, [ui.faceIndex])

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    // real size before the first paint (no jump from a guessed size when the editor appears or moves)
    setBox({ w: el.offsetWidth, h: el.offsetHeight }) // outer size: a scrollbar left from the guess does not count
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fit = Math.max(0.5, Math.min((box.w - 48) / (W + PAD * 2), (box.h - 48) / (H + PAD * 2)))
  const scale = ui.zoom === 'fit' ? fit : ui.zoom
  const scaleRef = useRef(scale)
  useEffect(() => {
    scaleRef.current = scale
  })

  // Ctrl + wheel (or a trackpad pinch) zooms around the pointer
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const old = scaleRef.current
      const next = Math.max(1, Math.min(16, old * Math.exp(-e.deltaY * 0.0015)))
      if (Math.abs(next - old) < 0.001) return
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left
      const py = e.clientY - r.top
      const k = next / old
      useStore.getState().setUI({ zoom: Math.round(next * 100) / 100 })
      requestAnimationFrame(() => {
        el.scrollLeft = (el.scrollLeft + px) * k - px
        el.scrollTop = (el.scrollTop + py) * k - py
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  const cw = (W + PAD * 2) * scale
  const ch = (H + PAD * 2) * scale

  // ---- draw (before paint, so a light/dark switch captures the canvas already repainted) --------
  useLayoutEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(cw * dpr)
    c.height = Math.round(ch * dpr)
    const ctx = c.getContext('2d')!
    const k = scale * dpr
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.setTransform(k, 0, 0, k, PAD * k, PAD * k)
    const b = Math.max(bleed, 0)
    const ghost = ui.panImage && ui.selected.length === 1 ? ui.selected[0] : undefined
    // whatever sticks out past the tag is shown faintly so it can still be grabbed and placed
    ctx.save()
    ctx.globalAlpha = 0.28
    drawFace(ctx, face, W, H, { project, row, quality: 'proxy', editor: true, background: false, ghost })
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(-b, -b, W + 2 * b, H + 2 * b)
    ctx.clip()
    drawFace(ctx, face, W, H, { project, row, quality: 'proxy', editor: true, ghost })
    ctx.restore()
    // dim the bleed strip that gets cut away
    if (b > 0) {
      // light screen: fade toward the gray backdrop; dark screen: just shade the paper a little,
      // so the strip reads as "slightly dimmed paper" on both instead of a heavy gray frame
      ctx.fillStyle = dark ? '#000000' : themeColor('--color-work')
      ctx.globalAlpha = dark ? 0.16 : 0.7
      ctx.beginPath()
      ctx.rect(-b, -b, W + 2 * b, H + 2 * b)
      ctx.rect(W, 0, -W, H)
      ctx.fill('evenodd')
      ctx.globalAlpha = 1
    }
    ctx.strokeStyle = 'rgba(25,31,40,0.5)'
    ctx.lineWidth = 1 / scale
    ctx.setLineDash([4 / scale, 3 / scale])
    ctx.strokeRect(0, 0, W, H)
    ctx.setLineDash([])
  }, [project, face, row, W, H, bleed, cw, ch, scale, tick, ui.panImage, ui.selected, dark])

  // ---- interaction ------------------------------------------------------------
  const toMm = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / scale - PAD, y: (e.clientY - r.top) / scale - PAD }
  }

  const hit = (x: number, y: number): El | null => {
    const tol = 2 / scale
    for (let i = face.elements.length - 1; i >= 0; i--) {
      const el = face.elements[i]
      if (el.hidden || !isVisible(el, row)) continue
      const p = toLocal(el, x, y)
      if (p.x >= -tol && p.y >= -tol && p.x <= el.w + tol && p.y <= el.h + tol) return el
    }
    return null
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const { setUI } = useStore.getState()
    const f = currentFace(useStore.getState())
    const pt = toMm(e)
    const handle = (e.target as HTMLElement).dataset.handle as Handle | undefined
    const sel = useStore.getState().ui.selected
    const orig = Object.fromEntries(f.elements.filter((x) => sel.includes(x.id)).map((x) => [x.id, x]))

    const panTarget = useStore.getState().ui.panImage && sel.length === 1 ? f.elements.find((x) => x.id === sel[0] && x.type === 'image') : undefined
    if (panTarget) {
      // while adjusting a picture, every drag moves that picture, even under text
      drag.current = { kind: 'pan', start: pt, orig: { [panTarget.id]: panTarget }, moved: false }
    } else if (handle && sel.length === 1) {
      drag.current = { kind: handle === 'rot' ? 'rotate' : 'resize', handle, start: pt, orig, moved: false }
    } else {
      const target = hit(pt.x, pt.y)
      if (!target) {
        setUI({ selected: [], panImage: false })
        return
      }
      let selected = sel
      if (e.shiftKey) selected = sel.includes(target.id) ? sel.filter((x) => x !== target.id) : [...sel, target.id]
      else if (!sel.includes(target.id)) selected = [target.id]
      const panning = useStore.getState().ui.panImage && target.type === 'image' && sel.length === 1 && sel[0] === target.id
      if (!panning && useStore.getState().ui.panImage) setUI({ panImage: false })
      setUI({ selected })
      const orig2 = Object.fromEntries(f.elements.filter((x) => selected.includes(x.id)).map((x) => [x.id, x]))
      drag.current = { kind: panning ? 'pan' : 'move', start: pt, orig: orig2, moved: false }
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const pt = toMm(e)
    let dx = pt.x - d.start.x
    let dy = pt.y - d.start.y
    if (!d.moved) {
      if (Math.hypot(dx, dy) * scale < 3) return
      d.moved = true
      useStore.getState().checkpoint()
    }
    const ids = Object.keys(d.orig)
    const f = currentFace(useStore.getState())
    const mutate = useStore.getState().mutate
    const edit = (fn: (el: El, o: El) => void) =>
      mutate(
        (p) => {
          const pf = p.faces.find((x) => x.id === f.id)!
          for (const el of pf.elements) if (d.orig[el.id] && !el.locked) fn(el, d.orig[el.id])
        },
        { history: false },
      )

    if (d.kind === 'move') {
      if (!e.altKey) {
        const snap = snapMove(f, ids, d.orig, dx, dy, W, H, 5 / scale)
        dx = snap.dx
        dy = snap.dy
        setGuides(snap.guides)
      }
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0)
      edit((el, o) => {
        el.x = round(o.x + dx)
        el.y = round(o.y + dy)
      })
    } else if (d.kind === 'pan') {
      edit((el, o) => {
        if (el.type !== 'image' || o.type !== 'image') return
        const r = rad(-el.rotation)
        let ox = o.offsetX + dx * Math.cos(r) - dy * Math.sin(r)
        let oy = o.offsetY + dx * Math.sin(r) + dy * Math.cos(r)
        const a = el.assetId ? useStore.getState().project.assets[el.assetId] : null
        if (a && el.fit === 'cover' && el.zoom >= 1) {
          // keep the frame covered: no empty edge can be dragged into view
          const ir = imageRect(a.width, a.height, el.w, el.h, 'cover', el.zoom)
          const mx = Math.max(0, (ir.w - el.w) / 2)
          const my = Math.max(0, (ir.h - el.h) / 2)
          ox = Math.max(-mx, Math.min(mx, ox))
          oy = Math.max(-my, Math.min(my, oy))
        }
        el.offsetX = round(ox)
        el.offsetY = round(oy)
      })
    } else if (d.kind === 'rotate') {
      const o = d.orig[ids[0]]
      const cx = o.x + o.w / 2
      const cy = o.y + o.h / 2
      let a = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI + 90
      if (e.shiftKey) a = Math.round(a / 15) * 15
      else for (const t of [0, 90, 180, 270, 360, -90]) if (Math.abs(a - t) < 3) a = t
      a = ((Math.round(a * 10) / 10) % 360 + 360) % 360
      edit((el) => void (el.rotation = a))
    } else if (d.kind === 'resize' && d.handle) {
      const o = d.orig[ids[0]]
      const h = d.handle
      const r = rad(-o.rotation)
      const lx = dx * Math.cos(r) - dy * Math.sin(r)
      const ly = dx * Math.sin(r) + dy * Math.cos(r)
      let w = o.w + (h.includes('e') ? lx : h.includes('w') ? -lx : 0)
      let hh = o.h + (h.includes('s') ? ly : h.includes('n') ? -ly : 0)
      const keep = (e.shiftKey || o.type === 'qr') && h.length === 2
      if (keep) {
        const k = Math.max(w / o.w, hh / o.h)
        w = o.w * k
        hh = o.h * k
      }
      w = Math.max(1, w)
      hh = Math.max(1, hh)
      // the opposite corner / edge stays where it was
      const ax = h.includes('w') ? o.w : h.includes('e') ? 0 : o.w / 2
      const ay = h.includes('n') ? o.h : h.includes('s') ? 0 : o.h / 2
      const anchor = toWorld(o, ax, ay)
      const nax = h.includes('w') ? w : h.includes('e') ? 0 : w / 2
      const nay = h.includes('n') ? hh : h.includes('s') ? 0 : hh / 2
      const rr = rad(o.rotation)
      const ox = nax - w / 2
      const oy = nay - hh / 2
      const cx = anchor.x - (ox * Math.cos(rr) - oy * Math.sin(rr))
      const cy = anchor.y - (ox * Math.sin(rr) + oy * Math.cos(rr))
      edit((el) => {
        el.w = round(w)
        el.h = round(hh)
        el.x = round(cx - w / 2)
        el.y = round(cy - hh / 2)
      })
    }
  }

  const onPointerUp = () => {
    drag.current = null
    setGuides({ x: [], y: [] })
  }

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    const pt = toMm(e)
    const t = hit(pt.x, pt.y)
    const sel = useStore.getState().ui.selected
    if (t && !sel.includes(t.id)) useStore.getState().setUI({ selected: [t.id], panImage: false })
    if (!t) useStore.getState().setUI({ selected: [], panImage: false })
    if (t || hasClipboard()) setMenu({ x: e.clientX, y: e.clientY })
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    const pt = toMm(e)
    const t = hit(pt.x, pt.y)
    if (t?.type === 'image' && t.assetId) useStore.getState().setUI({ selected: [t.id], panImage: true })
    if (t?.type === 'text') document.getElementById('text-content')?.focus()
  }

  const selected = face.elements.filter((x) => ui.selected.includes(x.id))
  const single = selected.length === 1 ? selected[0] : null

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-auto bg-work"
      onPointerDown={(e) => {
        // a click on the empty workspace clears the selection
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.workspace) useStore.getState().setUI({ selected: [], panImage: false })
      }}
      onContextMenu={(e) => {
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.workspace) {
          e.preventDefault()
          useStore.getState().setUI({ selected: [], panImage: false })
          if (hasClipboard()) setMenu({ x: e.clientX, y: e.clientY })
        }
      }}
    >
      <div data-workspace="1" className="flex min-h-full min-w-full items-center justify-center p-6">
        <div
          ref={cardRef}
          className="relative touch-none select-none"
          style={{ width: cw, height: ch, cursor: ui.panImage ? 'grab' : 'default' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={onDoubleClick}
          onContextMenu={onContextMenu}
        >
          <canvas ref={canvasRef} style={{ width: cw, height: ch }} className="block" />
          {selected.map((el) => (
            <SelBox key={el.id} el={el} scale={scale} handles={single === el && !el.locked && !ui.panImage} pan={ui.panImage && single === el} />
          ))}
          {guides.x.map((x, i) => (
            <div key={'gx' + i} className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#f04452]" style={{ left: (x + PAD) * scale }} />
          ))}
          {guides.y.map((y, i) => (
            <div key={'gy' + i} className="pointer-events-none absolute right-0 left-0 h-px bg-[#f04452]" style={{ top: (y + PAD) * scale }} />
          ))}
        </div>
      </div>
      {ui.panImage && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[13px] text-surface shadow-lg">{s.design.panHint}</div>
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}
      {!face.elements.length && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-surface px-4 py-2 text-[13px] text-sub shadow-md">{s.design.emptyCanvas}</div>
      )}
    </div>
  )
}

const round = (v: number) => Math.round(v * 100) / 100

/** right-click menu: the everyday actions without hunting for buttons */
function ContextMenu({ x, y, onClose }: { x: number; y: number; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })
  const st = useStore.getState()
  const sel = currentFace(st).elements.filter((e) => st.ui.selected.includes(e.id))
  const two = faceCount(st.project.spec) === 2
  const allLocked = sel.length > 0 && sel.every((e) => e.locked)

  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    // keep the whole menu on screen
    setPos({ x: Math.min(x, window.innerWidth - m.offsetWidth - 8), y: Math.min(y, window.innerHeight - m.offsetHeight - 8) })
  }, [x, y])
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  const item = (label: string, keys: string, run: () => void, danger = false) => (
    <button
      key={label}
      type="button"
      onClick={() => {
        run()
        onClose()
      }}
      className={`flex h-8 w-full items-center justify-between gap-6 rounded-md px-2.5 text-left text-[13px] hover:bg-panel ${danger ? 'text-danger' : 'text-ink'}`}
    >
      <span>{label}</span>
      <span className="text-[12px] text-muted">{keys}</span>
    </button>
  )
  const line = (k: string) => <div key={k} className="my-1 h-px bg-line" />
  const lock = () =>
    st.mutate((p) => {
      for (const el of p.faces[st.ui.faceIndex]?.elements ?? []) if (st.ui.selected.includes(el.id)) el.locked = !allLocked
    })

  return (
    <div ref={ref} role="menu" className="fixed z-[90] min-w-52 rounded-xl border border-line bg-surface p-1 shadow-[0_8px_28px_rgba(0,0,0,0.14)]" style={{ left: pos.x, top: pos.y }}>
      {sel.length > 0 && [
        item(s.design.copy, 'Ctrl+C', () => copySelected()),
        item(s.design.cut, 'Ctrl+X', () => copySelected(true)),
      ]}
      {hasClipboard() && item(s.design.paste, 'Ctrl+V', pasteClipboard)}
      {sel.length > 0 && [
        item(s.design.duplicateShort, 'Ctrl+D', () => duplicateSelected()),
        two ? item(s.design.copyToOther, '', () => duplicateSelected(true)) : null,
        line('l1'),
        item(s.design.toFront, 'Ctrl+Shift+]', () => reorderSelected('front')),
        item(s.design.forward, 'Ctrl+]', () => reorderSelected('up')),
        item(s.design.backward, 'Ctrl+[', () => reorderSelected('down')),
        item(s.design.toBack, 'Ctrl+Shift+[', () => reorderSelected('back')),
        line('l2'),
        item(allLocked ? s.design.unlock : s.design.lock, '', lock),
        item(s.design.deleteShort, 'Delete', deleteSelected, true),
      ]}
    </div>
  )
}

function SelBox({ el, scale, handles, pan }: { el: El; scale: number; handles: boolean; pan: boolean }) {
  const style: React.CSSProperties = {
    left: (el.x + PAD) * scale,
    top: (el.y + PAD) * scale,
    width: el.w * scale,
    height: el.h * scale,
    transform: `rotate(${el.rotation}deg)`,
  }
  const hs: [Handle, string][] = [
    ['nw', 'left-0 top-0 cursor-nwse-resize'],
    ['n', 'left-1/2 top-0 cursor-ns-resize'],
    ['ne', 'left-full top-0 cursor-nesw-resize'],
    ['e', 'left-full top-1/2 cursor-ew-resize'],
    ['se', 'left-full top-full cursor-nwse-resize'],
    ['s', 'left-1/2 top-full cursor-ns-resize'],
    ['sw', 'left-0 top-full cursor-nesw-resize'],
    ['w', 'left-0 top-1/2 cursor-ew-resize'],
  ]
  return (
    <div className={`pointer-events-none absolute outline ${pan ? 'outline-2 outline-dashed outline-accent' : 'outline-2 outline-accent'}`} style={style}>
      {handles && (
        <>
          {hs.map(([h, cls]) => (
            <div
              key={h}
              data-handle={h}
              className={`pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface shadow-sm ${cls}`}
            />
          ))}
          <div className="absolute top-0 left-1/2 h-5 w-px -translate-y-full bg-accent" />
          <div
            data-handle="rot"
            className="pointer-events-auto absolute top-0 left-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-[27px] cursor-grab rounded-full border-2 border-accent bg-surface shadow-sm"
          />
        </>
      )}
    </div>
  )
}

/** snap the moving selection to tag edges / centre and to other elements */
function snapMove(face: Face, ids: string[], orig: Record<string, El>, dx: number, dy: number, W: number, H: number, tol: number) {
  const moving = ids.map((i) => orig[i])
  const minX = Math.min(...moving.map((m) => m.x)) + dx
  const maxX = Math.max(...moving.map((m) => m.x + m.w)) + dx
  const minY = Math.min(...moving.map((m) => m.y)) + dy
  const maxY = Math.max(...moving.map((m) => m.y + m.h)) + dy
  const xs = [0, W / 2, W]
  const ys = [0, H / 2, H]
  for (const el of face.elements) {
    if (ids.includes(el.id) || el.hidden || el.rotation % 360) continue
    xs.push(el.x, el.x + el.w / 2, el.x + el.w)
    ys.push(el.y, el.y + el.h / 2, el.y + el.h)
  }
  const best = (cands: number[], vals: number[]) => {
    let d = Infinity
    let at: number | null = null
    for (const c of cands)
      for (const v of vals)
        if (Math.abs(c - v) < Math.abs(d) && Math.abs(c - v) <= tol) {
          d = c - v
          at = c
        }
    return { d: at === null ? 0 : d, at }
  }
  const bx = best(xs, [minX, (minX + maxX) / 2, maxX])
  const by = best(ys, [minY, (minY + maxY) / 2, maxY])
  return {
    dx: dx + bx.d,
    dy: dy + by.d,
    guides: { x: bx.at === null ? [] : [bx.at], y: by.at === null ? [] : [by.at] },
  }
}
