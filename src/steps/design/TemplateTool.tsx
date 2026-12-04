import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Paintbrush, Search, X } from 'lucide-react'
import { s } from '../../i18n'
import { useStore } from '../../store/useStore'
import { Button, ColorInput, Segmented, Select, Tip, cx } from '../../components/ui'
import { FaceCanvas } from '../../components/FaceCanvas'
import { usePreload } from '../../lib/hooks'
import { faceCount } from '../../lib/imposition'
import type { Face } from '../../model/types'
import { ROLES, guessFields, type Fields, type Role } from '../../model/fieldMatch'
import {
  DEFAULT_BRAND,
  PALETTES,
  buildTemplate,
  detectBrand,
  normHex,
  recolorFaces,
  sampleRow,
  type Brand,
  type DesignTemplate,
  type Side,
} from '../../model/designTemplates'
import { CATEGORIES, filterTemplates } from '../../model/themeTemplates'

const BRAND_KEY = 'nametag-brand'

/** the brand colours are remembered in this browser, so the next event starts with them */
function loadBrand(fallback: Brand | null): Brand {
  try {
    const v = JSON.parse(localStorage.getItem(BRAND_KEY) ?? 'null')
    if (v && /^#[0-9a-f]{6}$/i.test(v.main) && /^#[0-9a-f]{6}$/i.test(v.accent)) return v
  } catch {
    /* ignore */
  }
  return fallback ?? DEFAULT_BRAND
}

/** column choices made by hand, per list (kept while the page is open, also when the panel closes) */
const chosen = new Map<string, Fields>()
const listKey = (columns: string[]) => columns.join('␟')
const lastSearch = { query: '', cat: '' }

/** {a} <-> {b} in every text and QR on these faces (a column moved to another line, or two lines swapped) */
function swapTokens(faces: Face[], a: string, b: string) {
  const map: Record<string, string> = { [a]: b, [b]: a }
  const fix = (t: string) => t.replace(/\{([^{}]+)\}/g, (all, key: string) => (key.trim() in map ? `{${map[key.trim()]}}` : all))
  for (const f of faces) for (const e of f.elements) if (e.type === 'text' || e.type === 'qr') e.text = fix(e.text)
}

type Mode = 'both' | 'one'

/** ready-made designs, front and back, drawn in the chosen brand colours */
export function TemplateTool() {
  const project = useStore((st) => st.project)
  const previewRow = useStore((st) => st.ui.previewRow)
  const faceIndex = useStore((st) => st.ui.faceIndex)
  const { width: W, height: H, bleed } = project.spec
  const design = useMemo(() => project.faces.slice(0, faceCount(project.spec)), [project.faces, project.spec])
  const two = design.length === 2
  const side: Side = two && faceIndex === 1 ? 'back' : 'front'

  // ---- colours
  const found = useMemo(() => detectBrand(design), [design])
  const [brand, setBrand] = useState<Brand>(() => loadBrand(found && { main: found.main, accent: found.accent ?? DEFAULT_BRAND.accent }))
  useEffect(() => {
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify(brand))
    } catch {
      /* private mode */
    }
  }, [brand])
  const differs = !!found && (found.main !== normHex(brand.main) || (!!found.accent && found.accent !== normHex(brand.accent)))

  // ---- which column goes on which line
  const { columns, photoColumn, rows } = project.data
  const key = listKey(columns)
  const guessed = useMemo(() => guessFields(columns, rows, photoColumn), [columns, rows, photoColumn])
  const [manual, setManual] = useState<{ key: string; f: Fields } | null>(() => (chosen.has(key) ? { key, f: chosen.get(key)! } : null))
  const fields = manual?.key === key ? manual.f : guessed
  const setField = (role: Role, col: string | null) => {
    const next: Fields = { ...fields, [role]: col }
    const old = fields[role]
    // a column already on another line trades places with this one
    if (col) for (const r of ROLES) if (r !== role && fields[r] === col) next[r] = old
    chosen.set(key, next)
    setManual({ key, f: next })
    // the design on the tag follows, when it already uses the old column
    if (old && col && old !== col) useStore.getState().mutate((p) => swapTokens(p.faces, old, col))
  }

  // ---- first pick fills front and back; after that one face at a time
  const firstTime = !design.some((f) => f.template)
  // the choice resets when the design goes from "no template yet" to "has one"
  const [picked, setPicked] = useState<{ first: boolean; mode: Mode } | null>(null)
  const mode: Mode = picked?.first === firstTime ? picked.mode : firstTime ? 'both' : 'one'
  const setMode = (m: Mode) => setPicked({ first: firstTime, mode: m })
  const pairs = two && mode === 'both'

  // ---- search and kind of event (kept while the page is open)
  const [query, setQuery] = useState(lastSearch.query)
  const [cat, setCat] = useState(lastSearch.cat)
  useEffect(() => void Object.assign(lastSearch, { query, cat }), [query, cat])
  const list = useMemo(() => filterTemplates(query, cat), [query, cat])

  // ---- thumbnails
  // they show the person picked in the preview, or a made-up one before a list is in
  const row = useMemo(() => rows[previewRow] ?? rows[0] ?? sampleRow(fields), [rows, previewRow, fields])
  const thumbs = useMemo(
    () =>
      list.map((t) => {
        const make = (sd: Side): Face => ({ id: `${t.id}-${sd}`, name: s.tpl.names[t.id], ...buildTemplate(t, { W, H, bleed, brand, fields, side: sd }) })
        return { front: make('front'), back: make('back') }
      }),
    [list, W, H, bleed, brand, fields],
  )
  const thumbFaces = useMemo(() => thumbs.flatMap((t) => [t.front, t.back]), [thumbs])
  const thumbRows = useMemo(() => [row], [row])
  usePreload(project, thumbFaces, thumbRows)

  const apply = (t: DesignTemplate) => {
    const st = useStore.getState()
    const make = (sd: Side) => buildTemplate(t, { W, H, bleed, brand, fields, side: sd })
    const put = (f: Face, sd: Side) => {
      Object.assign(f, make(sd))
      f.template = t.id
    }
    st.mutate((p) => {
      const faces = p.faces.slice(0, faceCount(p.spec))
      if (pairs) faces.forEach((f, i) => put(f, i === 0 ? 'front' : 'back'))
      else {
        const i = two ? faceIndex : 0
        put(faces[i], i === 1 ? 'back' : 'front')
        // an empty other side gets the matching design too: nothing is lost
        const other = faces[1 - i]
        if (other && !other.elements.length) put(other, i === 1 ? 'front' : 'back')
      }
    })
    const name = s.tpl.names[t.id]
    st.setUI({ selected: [], preview: false, panImage: false, notice: s.tpl.applied(name) })
  }

  const recolor = () => {
    if (!found) return
    const st = useStore.getState()
    let n = 0
    st.mutate((p) => {
      n = recolorFaces(p.faces.slice(0, faceCount(p.spec)), found, brand)
    })
    st.setUI({ notice: n ? s.tpl.colorsApplied : s.tpl.noColorsFound })
  }

  const [showCols, setShowCols] = useState(false)
  const thumbW = 124
  const colOptions = [{ value: '', label: s.tpl.noColumn }, ...columns.filter((c) => c !== photoColumn).map((c) => ({ value: c, label: c }))]

  return (
    <div>
      <div className="mb-2 text-[12px] font-semibold text-sub">{s.tpl.brand}</div>
      {/* ready colour pairs: half main, half accent */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PALETTES.map((p) => {
          const on = normHex(brand.main) === normHex(p.main) && normHex(brand.accent) === normHex(p.accent)
          return (
            <button
              key={p.main + p.accent}
              type="button"
              aria-label={`${p.main} · ${p.accent}`}
              aria-pressed={on}
              title={`${p.main} · ${p.accent}`}
              onClick={() => setBrand({ ...p })}
              className={cx('h-7 w-7 rounded-full transition-transform hover:scale-110', on ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]')}
              style={{ background: `linear-gradient(135deg, ${p.main} 50%, ${p.accent} 50%)` }}
            />
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">{s.tpl.main}</span>
          <ColorInput value={brand.main} onChange={(v) => v && setBrand((b) => ({ ...b, main: v }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">{s.tpl.accent}</span>
          <ColorInput value={brand.accent} onChange={(v) => v && setBrand((b) => ({ ...b, accent: v }))} />
        </label>
      </div>
      {differs && (
        <Button size="sm" variant="soft" className="mt-3 w-full" onClick={recolor}>
          <Paintbrush size={14} /> {s.tpl.applyColors}
        </Button>
      )}

      {columns.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showCols}
            onClick={() => setShowCols(!showCols)}
            className="mt-4 flex w-full items-center gap-1 rounded-lg py-1 text-left text-[12px] font-semibold text-sub hover:text-ink"
          >
            <span className="shrink-0">{s.tpl.columns}</span>
            {!showCols && (
              <span className="min-w-0 truncate font-normal text-muted">
                · {ROLES.map((r) => fields[r]).filter(Boolean).join(', ') || s.tpl.noColumn}
              </span>
            )}
            <ChevronDown size={14} className={cx('ml-auto shrink-0 text-muted transition-transform', showCols && 'rotate-180')} />
          </button>
          <div className={cx('mt-1.5 space-y-1.5', !showCols && 'hidden')}>
            {ROLES.map((role) => (
              <div key={role} className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-[12px] text-sub">{s.tpl.role[role]}</span>
                <Select<string> className="flex-1" value={fields[role] ?? ''} options={colOptions} onChange={(v) => setField(role, v || null)} />
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-5 mb-2 text-[12px] font-semibold text-sub">{s.tpl.pick}</div>
      {two && (
        <Segmented<Mode>
          size="sm"
          className="mb-2 flex w-full"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'both', label: s.tpl.modeBoth },
            { value: 'one', label: design[faceIndex]?.name ?? '' },
          ]}
        />
      )}
      <div className="mb-2 flex h-9 items-center gap-2 rounded-[10px] bg-panel px-2.5 focus-within:ring-2 focus-within:ring-accent/40">
        <Search size={15} className="shrink-0 text-muted" />
        <input
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
          value={query}
          placeholder={s.tpl.search}
          aria-label={s.tpl.search}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button type="button" className="text-muted hover:text-ink" aria-label={s.common.close} onClick={() => setQuery('')}>
            <X size={14} />
          </button>
        )}
      </div>
      {/* one row that scrolls sideways, so the designs start near the top */}
      <div className="scroll-thin fade-x -mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1">
        {['', ...CATEGORIES].map((c) => (
          <button
            key={c || 'all'}
            type="button"
            onClick={() => setCat(c)}
            className={cx(
              'shrink-0 rounded-full px-2.5 py-1 text-[12px] whitespace-nowrap transition-colors',
              cat === c ? 'bg-ink font-semibold text-surface' : 'bg-panel text-sub hover:bg-panel-2 hover:text-ink',
            )}
          >
            {c ? s.tpl.cats[c] : s.tpl.allCats}
          </button>
        ))}
      </div>
      {!list.length && <p className="rounded-xl bg-panel p-3 text-[13px] text-sub">{s.tpl.noMatch}</p>}
      <div className={cx('grid gap-2', pairs ? 'grid-cols-1' : 'grid-cols-2')}>
        {list.map((t, i) => {
          const shown = pairs ? [thumbs[i].front, thumbs[i].back] : [side === 'back' ? thumbs[i].back : thumbs[i].front]
          return (
            <Tip key={t.id} label={s.tpl.use(s.tpl.names[t.id])} side="bottom">
              <button type="button" onClick={() => apply(t)} className="group flex w-full flex-col items-center gap-1.5 rounded-xl p-1 transition-colors hover:bg-panel">
                <span className="flex gap-1.5">
                  {shown.map((f) => (
                    <FaceCanvas
                      key={f.id}
                      face={f}
                      project={project}
                      row={row}
                      width={thumbW}
                      className="rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] transition-shadow group-hover:shadow-[0_0_0_2px_var(--color-accent)]"
                    />
                  ))}
                </span>
                <span className="text-[12px] text-sub group-hover:text-ink">{s.tpl.names[t.id]}</span>
              </button>
            </Tip>
          )
        })}
      </div>
    </div>
  )
}
