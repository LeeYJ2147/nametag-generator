import { useEffect, useMemo, useState } from 'react'
import { ClipboardPaste, FileSpreadsheet, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react'
import { s } from '../i18n'
import { isStalePart } from '../lib/lazy'
import { useStore } from '../store/useStore'
import { Button, Group, IconButton, Note, Section, Select, TextArea, cx, pickFiles } from '../components/ui'
import { PhotoSetup } from '../components/PhotoSetup'
import { guessHeaderRow, parsePasted, readSheetFile, toTable, type RawSheet } from '../lib/sheetImport'
import { renameColumn, usedColumns } from '../lib/template'
import { takeHandoff } from '../lib/handoff'
import type { Project } from '../model/types'

const SHEET_ACCEPT = '.xlsx,.xls,.csv,.tsv,.txt,.ods'
type Pending = { name: string; sheets: RawSheet[] }

export function DataStep() {
  const data = useStore((st) => st.project.data)
  const [pending, setPending] = useState<Pending | null>(null)
  const hasData = data.columns.length > 0
  // a file dropped on the intro page opens here, in the usual preview
  const read = useReader(setPending)
  useEffect(() => {
    const f = takeHandoff()
    if (f) void read(f)
  }, [read])
  return (
    <div className="flex h-full bg-panel max-md:flex-col max-md:overflow-y-auto">
      <div className="min-w-0 flex-1 overflow-auto max-md:min-h-[65vh]">
        {pending ? <Preview pending={pending} onDone={() => setPending(null)} /> : hasData ? <DataTable onRead={setPending} /> : <Importer onRead={setPending} />}
      </div>
      {hasData && !pending && (
        <aside className="scroll-thin w-80 shrink-0 overflow-auto border-l border-line bg-surface max-md:w-full max-md:overflow-visible max-md:border-t max-md:border-l-0">
          <Links />
          <Group title={s.data.photos} info={s.data.photosAbout} open={!!data.photoColumn}>
            <PhotoSetup />
          </Group>
        </aside>
      )}
    </div>
  )
}

/** put a table straight into the project */
function applyTable(name: string, table: { columns: string[]; rows: Record<string, string>[] }) {
  useStore.getState().mutate((p) => {
    p.data.columns = table.columns
    p.data.rows = table.rows
    p.data.sourceName = name
    p.output.excluded = []
    if (p.data.photoColumn && !table.columns.includes(p.data.photoColumn)) p.data.photoColumn = null
    if (!p.data.photoColumn) {
      const guess = table.columns.find((c) => s.detect.photoColumn.test(c))
      if (guess) p.data.photoColumn = guess
    }
    if (p.name === s.app.untitled) p.name = name.replace(/\.[^.]+$/, '')
  })
}

function useReader(onRead: (p: Pending) => void) {
  return useMemo(
    () => async (f: File) => {
      try {
        onRead({ name: f.name, sheets: await readSheetFile(f) })
      } catch (e) {
        console.error(e)
        alert(isStalePart(e) ? s.app.updated : s.data.readFailed)
      }
    },
    [onRead],
  )
}

function Importer({ onRead }: { onRead: (p: Pending) => void }) {
  const read = useReader(onRead)
  const [over, setOver] = useState(false)
  const [paste, setPaste] = useState<string | null>(null)
  return (
    <div className="mx-auto max-w-2xl px-6 pt-14 pb-10">
      <h1 className="text-[26px] font-bold tracking-tight">{s.data.title}</h1>

      <button
        type="button"
        className={cx(
          'mt-8 flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-surface px-6 py-12 transition-colors',
          over ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-accent/60',
        )}
        onClick={async () => {
          const [f] = await pickFiles(SHEET_ACCEPT)
          if (f) void read(f)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const f = e.dataTransfer.files[0]
          if (f) void read(f)
        }}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <FileSpreadsheet size={28} />
        </span>
        <span className="text-[17px] font-semibold max-md:hidden">{s.data.drop}</span>
        <span className="text-[13px] text-muted">{s.data.formats}</span>
        <span className="mt-2 inline-flex h-10 items-center rounded-xl bg-accent px-5 text-[15px] font-semibold text-white">{s.data.pickFile}</span>
      </button>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile icon={<ClipboardPaste size={20} />} title={s.data.paste} active={paste !== null} onClick={() => setPaste(paste === null ? '' : null)} />
        <Tile
          icon={<Sparkles size={20} />}
          title={s.data.sample}
          onClick={() => applyTable(s.data.sampleName, toTable(s.data.sampleRows, 0))}
        />
      </div>

      {paste !== null && (
        <div className="mt-4 space-y-3 rounded-2xl bg-surface p-4">
          <p className="text-[13px] text-sub">{s.data.pasteHint}</p>
          <TextArea className="h-40 font-mono text-[12px]" placeholder={s.data.pastePlaceholder} value={paste} onChange={(e) => setPaste(e.target.value)} autoFocus />
          <div className="flex justify-end">
            <Button variant="primary" disabled={!paste.trim()} onClick={async () => onRead({ name: s.data.pastedName, sheets: [{ name: 'Sheet1', grid: await parsePasted(paste) }] })}>
              {s.data.pasteApply}
            </Button>
          </div>
        </div>
      )}

    </div>
  )
}

function Tile({ icon, title, sub, onClick, active }: { icon: React.ReactNode; title: string; sub?: string; onClick: () => void; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('flex items-center gap-3 rounded-2xl bg-surface p-4 text-left transition-colors hover:bg-panel/50', active && 'ring-2 ring-accent')}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-panel text-sub">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">{title}</span>
        {sub && <span className="block truncate text-[13px] text-muted">{sub}</span>}
      </span>
    </button>
  )
}

function Preview({ pending, onDone }: { pending: Pending; onDone: () => void }) {
  const [sheetIdx, setSheetIdx] = useState(() => Math.max(0, pending.sheets.findIndex((x) => x.grid.length > 0)))
  const grid = pending.sheets[sheetIdx]?.grid ?? []
  const [header, setHeader] = useState(() => guessHeaderRow(grid))
  const table = useMemo(() => toTable(grid, header), [grid, header])
  const shown = grid.slice(0, 80)
  const width = Math.max(1, ...shown.map((r) => r.length))
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-4 border-b border-line bg-surface px-6 py-4">
        <div className="min-w-0">
          <h1 className="truncate text-[20px] font-bold">{s.data.checkTitle(table.rows.length)}</h1>
          <p className="mt-0.5 text-[13px] text-sub">{s.data.headerRowHint}</p>
        </div>
        {pending.sheets.length > 1 && (
          <Select
            className="w-48"
            value={sheetIdx}
            onChange={(i) => {
              setSheetIdx(i)
              setHeader(guessHeaderRow(pending.sheets[i].grid))
            }}
            options={pending.sheets.map((sh, i) => ({ value: i, label: `${s.data.sheet} · ${sh.name} (${sh.grid.length})` }))}
          />
        )}
        <div className="ml-auto flex gap-2">
          <Button onClick={onDone}>{s.app.cancel}</Button>
          <Button
            variant="primary"
            disabled={!table.columns.length}
            onClick={() => {
              applyTable(pending.name, table)
              onDone()
            }}
          >
            {s.data.useThis}
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-6 max-md:p-3">
        <div className="overflow-hidden rounded-2xl bg-surface">
          <table className="w-full border-collapse text-[13px]">
            <tbody>
              {shown.map((r, i) => (
                <tr
                  key={i}
                  onClick={() => setHeader(i)}
                  className={cx('cursor-pointer', i === header ? 'bg-accent-soft font-semibold text-accent' : i < header ? 'text-faint' : 'hover:bg-panel/60')}
                >
                  <td className="w-12 border-b border-line px-3 py-2 text-right text-muted tabular-nums">{i === header ? s.data.headerTag : i + 1}</td>
                  {Array.from({ length: width }, (_, c) => (
                    <td key={c} className="max-w-56 truncate border-b border-line px-3 py-2">
                      {r[c] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function DataTable({ onRead }: { onRead: (p: Pending) => void }) {
  const data = useStore((st) => st.project.data)
  const mutate = useStore((st) => st.mutate)
  const read = useReader(onRead)
  const [limit, setLimit] = useState(300)
  // a column's width follows its longest text (wide letters such as Korean count double), within limits
  const widths = useMemo(() => {
    const len = (v: string) => [...v].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e7f ? 2 : 1), 0)
    const out: Record<string, number> = {}
    for (const c of data.columns) {
      let m = len(c)
      for (const r of data.rows.slice(0, 300)) m = Math.max(m, len(r[c] ?? ''))
      out[c] = Math.min(36, Math.max(6, m + 3))
    }
    return out
  }, [data.columns, data.rows])
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b border-line bg-surface px-6 py-4 max-md:flex-wrap max-md:gap-y-2.5 max-md:px-4 max-md:py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <FileSpreadsheet size={20} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[18px] font-bold">{data.sourceName}</h1>
          <p className="text-[13px] text-sub">{s.data.summary(data.rows.length, data.columns.length)}</p>
        </div>
        <div className="ml-auto flex gap-1.5 max-md:ml-0 max-md:basis-full">
          <Button
            size="sm"
            onClick={async () => {
              const [f] = await pickFiles(SHEET_ACCEPT)
              if (f) void read(f)
            }}
          >
            <RefreshCw size={15} /> {s.data.replace}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              confirm(s.data.clearConfirm) &&
              mutate((p) => {
                p.data.rows = []
                p.data.columns = []
                p.data.sourceName = null
                p.output.excluded = []
              })
            }
          >
            <Trash2 size={15} /> {s.data.clear}
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-6 max-md:p-3">
        <div className="overflow-hidden rounded-2xl bg-surface">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface">
              <tr>
                <th className="w-12 border-b border-line px-3 py-2.5" />
                {data.columns.map((c) => (
                  <th key={c} style={{ width: `${widths[c]}ch` }} className="border-b border-line px-3 py-2.5 text-left font-semibold whitespace-nowrap text-sub">
                    {c}
                  </th>
                ))}
                <th className="w-10 border-b border-line" />
              </tr>
            </thead>
            <tbody>
              {data.rows.slice(0, limit).map((r, i) => (
                <tr key={i} className="group hover:bg-panel/50">
                  <td className="border-b border-line px-3 text-right text-muted tabular-nums">{i + 1}</td>
                  {data.columns.map((c) => (
                    <td key={c} className="border-b border-line p-0">
                      <input
                        size={1}
                        className="h-9 w-full min-w-20 bg-transparent px-3 outline-none focus:bg-accent-soft"
                        value={r[c] ?? ''}
                        onChange={(e) => mutate((p) => void (p.data.rows[i][c] = e.target.value), { coalesce: `cell-${i}-${c}` })}
                      />
                    </td>
                  ))}
                  <td className="border-b border-line text-center">
                    <span className="invisible group-hover:visible">
                      <IconButton
                        label={s.data.deleteRow}
                        size={26}
                        tone="danger"
                        onClick={() =>
                          mutate((p) => {
                            p.data.rows.splice(i, 1)
                            p.output.excluded = p.output.excluded.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x))
                          })
                        }
                      >
                        <X size={14} />
                      </IconButton>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            className="flex h-10 w-full items-center justify-center gap-1.5 text-[13px] text-sub hover:bg-panel/60"
            onClick={() => mutate((p) => void p.data.rows.push(Object.fromEntries(p.data.columns.map((c) => [c, '']))))}
          >
            <Plus size={15} /> {s.data.addRow}
          </button>
        </div>
        {data.rows.length > limit && (
          <Button className="mt-3" size="sm" onClick={() => setLimit(limit + 500)}>
            +{Math.min(500, data.rows.length - limit)}
          </Button>
        )}
      </div>
    </div>
  )
}

export function columnsUsedByDesign(p: Project): string[] {
  const set = new Set<string>()
  for (const f of p.faces)
    for (const el of f.elements) {
      if (el.type === 'text' || el.type === 'qr') usedColumns(el.text).forEach((c) => set.add(c))
      if (el.condition?.column) set.add(el.condition.column)
    }
  return [...set]
}

/** shows which list column each {token} in the design reads, and lets the user re-point missing ones */
function Links() {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const used = columnsUsedByDesign(project)
  const cols = project.data.columns
  const missing = used.filter((u) => !cols.includes(u))
  const rename = (from: string, to: string) =>
    mutate((p) => {
      for (const f of p.faces)
        for (const el of f.elements) {
          if (el.type === 'text' || el.type === 'qr') el.text = renameColumn(el.text, from, to)
          if (el.condition?.column === from) el.condition.column = to
        }
    })
  if (!used.length) return null
  return (
    <Section title={s.data.links} info={s.data.linksHint}>
      {missing.length > 0 && <Note tone="warn">{s.data.linksMissing(missing.length)}</Note>}
      {used.map((u) => {
        const ok = cols.includes(u)
        return (
          <div key={u} className="flex items-center gap-2">
            <span className={cx('w-24 shrink-0 truncate text-[13px] font-medium', ok ? 'text-sub' : 'text-danger')} title={u}>
              {u}
            </span>
            <Select
              className="flex-1"
              value={ok ? u : ''}
              onChange={(v) => v && v !== u && rename(u, v)}
              options={[...(ok ? [] : [{ value: '', label: s.data.linkMissing }]), ...cols.map((c) => ({ value: c, label: c }))]}
            />
          </div>
        )
      })}
    </Section>
  )
}
