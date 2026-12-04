import { useMemo, useState } from 'react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { Button, Check, FilePick, Note, Section, Select, cx } from '../components/ui'
import { guessHeaderRow, parsePasted, readSheetFile, toTable, type RawSheet } from '../lib/sheetImport'
import { normalizeFileKey, renameColumn, usedColumns } from '../lib/template'
import { importImageFile } from '../lib/assets'
import { newText } from '../model/defaults'
import type { Asset, Project } from '../model/types'

const SAMPLE: string[][] = [
  ['소속', '이름', '직함', '구분', '이메일'],
  ['기획조정실', '김서연', '실장', '임원', 'seoyeon@example.com'],
  ['기획조정실', '이도윤', '주무관', '직원', 'doyoon@example.com'],
  ['디지털혁신과', '박지호', '과장', '직원', 'jiho@example.com'],
  ['디지털혁신과', '최하은', '사무관', '직원', 'haeun@example.com'],
  ['대외협력팀', '정민준', '팀장', '스태프', 'minjun@example.com'],
  ['대외협력팀', '강수아', '연구원', '스태프', 'sua@example.com'],
  ['한국정보화진흥원 미래전략연구소', '윤시우', '선임연구위원', '외부', 'siwoo@example.com'],
  ['초청', '남궁하늘', '교수', '외부', 'haneul@example.com'],
]

export function DataStep() {
  const data = useStore((st) => st.project.data)
  const [pending, setPending] = useState<{ name: string; sheets: RawSheet[] } | null>(null)

  const hasData = data.columns.length > 0
  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1 overflow-auto p-6">
        {pending ? (
          <Preview pending={pending} onDone={() => setPending(null)} />
        ) : hasData ? (
          <DataTable />
        ) : (
          <Importer onRead={setPending} />
        )}
      </div>
      {hasData && !pending && (
        <aside className="w-80 shrink-0 overflow-auto border-l border-line bg-white">
          <SourceBox onRead={setPending} />
          <Links />
          <QuickBoxes />
          <Photos />
        </aside>
      )}
    </div>
  )
}

function useReader(onRead: (p: { name: string; sheets: RawSheet[] }) => void) {
  return async (f: File) => {
    try {
      onRead({ name: f.name, sheets: await readSheetFile(f) })
    } catch (e) {
      console.error(e)
      alert(s.data.readFailed)
    }
  }
}

function Importer({ onRead }: { onRead: (p: { name: string; sheets: RawSheet[] }) => void }) {
  const read = useReader(onRead)
  const [over, setOver] = useState(false)
  const [paste, setPaste] = useState<string | null>(null)
  return (
    <div className="mx-auto max-w-xl pt-8">
      <h1 className="mb-2 text-lg font-semibold">{s.data.title}</h1>
      <p className="mb-5 text-muted">{s.data.intro}</p>
      <div
        className={cx(
          'flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-10',
          over ? 'border-accent bg-accent-soft' : 'border-[#c5c9ce] bg-panel',
        )}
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
        <FilePick variant="primary" accept=".xlsx,.xls,.csv,.tsv,.txt,.ods" onFiles={([f]) => read(f)}>
          {s.data.pickFile}
        </FilePick>
        <span className="text-xs text-muted">{s.data.drop}</span>
      </div>
      <div className="mt-4 flex gap-2">
        <Button onClick={() => setPaste(paste === null ? '' : null)} active={paste !== null}>
          {s.data.paste}
        </Button>
        <Button variant="ghost" onClick={() => onRead({ name: s.data.sampleName, sheets: [{ name: 'Sheet1', grid: SAMPLE }] })}>
          {s.data.sample}
        </Button>
      </div>
      {paste !== null && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted">{s.data.pasteHint}</p>
          <textarea
            className="h-40 w-full rounded border border-line p-2 font-mono text-xs outline-none focus:border-accent"
            placeholder={s.data.pastePlaceholder}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          <Button variant="primary" disabled={!paste.trim()} onClick={async () => onRead({ name: s.data.pastedName, sheets: [{ name: 'Sheet1', grid: await parsePasted(paste) }] })}>
            {s.common.apply}
          </Button>
        </div>
      )}
      <div className="mt-8">
        <Note>{s.data.noData}</Note>
      </div>
    </div>
  )
}

function Preview({ pending, onDone }: { pending: { name: string; sheets: RawSheet[] }; onDone: () => void }) {
  const [sheetIdx, setSheetIdx] = useState(() => Math.max(0, pending.sheets.findIndex((x) => x.grid.length > 0)))
  const grid = pending.sheets[sheetIdx]?.grid ?? []
  const [header, setHeader] = useState(() => guessHeaderRow(grid))
  const table = useMemo(() => toTable(grid, header), [grid, header])
  const mutate = useStore((st) => st.mutate)

  const apply = () => {
    mutate((p) => {
      p.data.columns = table.columns
      p.data.rows = table.rows
      p.data.sourceName = pending.name
      p.output.excluded = []
      if (p.data.photoColumn && !table.columns.includes(p.data.photoColumn)) p.data.photoColumn = null
      if (!p.data.photoColumn) {
        const guess = table.columns.find((c) => s.detect.photoColumn.test(c))
        if (guess) p.data.photoColumn = guess
      }
      if (p.name === s.app.untitled) p.name = pending.name.replace(/\.[^.]+$/, '')
    })
    onDone()
  }

  const shown = grid.slice(0, 60)
  const width = Math.max(1, ...shown.map((r) => r.length))
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <div className="text-xs text-muted">{pending.name}</div>
          <h1 className="text-lg font-semibold">{s.data.loaded(pending.name, table.rows.length)}</h1>
        </div>
        {pending.sheets.length > 1 && (
          <div className="w-48">
            <span className="mb-1 block text-xs text-muted">{s.data.sheet}</span>
            <Select
              value={sheetIdx}
              onChange={(i) => {
                setSheetIdx(i)
                setHeader(guessHeaderRow(pending.sheets[i].grid))
              }}
              options={pending.sheets.map((sh, i) => ({ value: i, label: `${sh.name} (${sh.grid.length})` }))}
            />
          </div>
        )}
        <div className="ml-auto flex gap-2">
          <Button onClick={onDone}>{s.app.cancel}</Button>
          <Button variant="primary" onClick={apply} disabled={!table.columns.length}>
            {s.data.useThis}
          </Button>
        </div>
      </div>
      <p className="mb-2 text-xs text-muted">{s.data.headerRowHint}</p>
      <div className="overflow-auto rounded border border-line">
        <table className="w-full border-collapse text-xs">
          <tbody>
            {shown.map((r, i) => (
              <tr
                key={i}
                onClick={() => setHeader(i)}
                className={cx('cursor-pointer', i === header ? 'bg-accent-soft font-semibold' : i < header ? 'text-[#b0b4b9]' : 'hover:bg-panel')}
              >
                <td className="w-10 border-b border-line px-2 py-1.5 text-right text-muted tabular-nums">{i + 1}</td>
                {Array.from({ length: width }, (_, c) => (
                  <td key={c} className="max-w-56 truncate border-b border-l border-line px-2 py-1.5">
                    {r[c] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function DataTable() {
  const data = useStore((st) => st.project.data)
  const mutate = useStore((st) => st.mutate)
  const [limit, setLimit] = useState(300)
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <h1 className="text-lg font-semibold">{s.data.loaded(data.sourceName ?? '', data.rows.length)}</h1>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => mutate((p) => void p.data.rows.push(Object.fromEntries(p.data.columns.map((c) => [c, '']))))}
        >
          {s.data.addRow}
        </Button>
      </div>
      <div className="overflow-auto rounded border border-line">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 bg-panel">
            <tr>
              <th className="w-10 border-b border-line px-2 py-1.5" />
              {data.columns.map((c) => (
                <th key={c} className="border-b border-l border-line px-2 py-1.5 text-left font-semibold">
                  {c}
                </th>
              ))}
              <th className="w-8 border-b border-line" />
            </tr>
          </thead>
          <tbody>
            {data.rows.slice(0, limit).map((r, i) => (
              <tr key={i} className="group">
                <td className="border-b border-line px-2 text-right text-muted tabular-nums">{i + 1}</td>
                {data.columns.map((c) => (
                  <td key={c} className="border-b border-l border-line p-0">
                    <input
                      className="h-7 w-full min-w-24 bg-transparent px-2 outline-none focus:bg-accent-soft"
                      value={r[c] ?? ''}
                      onChange={(e) => mutate((p) => void (p.data.rows[i][c] = e.target.value), { coalesce: `cell-${i}-${c}` })}
                    />
                  </td>
                ))}
                <td className="border-b border-line text-center">
                  <button
                    type="button"
                    className="invisible text-muted group-hover:visible hover:text-[#b42318]"
                    aria-label={s.common.delete}
                    onClick={() =>
                      mutate((p) => {
                        p.data.rows.splice(i, 1)
                        p.output.excluded = p.output.excluded.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x))
                      })
                    }
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.length > limit && (
        <Button className="mt-2" size="sm" onClick={() => setLimit(limit + 500)}>
          +{Math.min(500, data.rows.length - limit)}
        </Button>
      )}
    </div>
  )
}

function SourceBox({ onRead }: { onRead: (p: { name: string; sheets: RawSheet[] }) => void }) {
  const read = useReader(onRead)
  const mutate = useStore((st) => st.mutate)
  return (
    <Section>
      <div className="flex gap-2">
        <FilePick size="sm" accept=".xlsx,.xls,.csv,.tsv,.txt,.ods" onFiles={([f]) => read(f)}>
          {s.data.replace}
        </FilePick>
        <Button
          size="sm"
          variant="danger"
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
          {s.data.clear}
        </Button>
      </div>
    </Section>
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

function Links() {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const used = columnsUsedByDesign(project)
  const cols = project.data.columns
  const rename = (from: string, to: string) =>
    mutate((p) => {
      for (const f of p.faces)
        for (const el of f.elements) {
          if (el.type === 'text' || el.type === 'qr') el.text = renameColumn(el.text, from, to)
          if (el.condition?.column === from) el.condition.column = to
        }
    })
  return (
    <Section title={s.data.links}>
      <p className="text-[11px] leading-snug text-muted">{s.data.linksHint}</p>
      {!used.length && <p className="text-xs text-muted">{s.data.noLinks}</p>}
      {used.map((u) => {
        const ok = cols.includes(u)
        return (
          <div key={u} className="flex items-center gap-2">
            <span className={cx('w-24 shrink-0 truncate font-mono text-xs', !ok && 'text-[#b42318]')} title={u}>{`{${u}}`}</span>
            <span className="text-muted">→</span>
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

function QuickBoxes() {
  const project = useStore((st) => st.project)
  const mutate = useStore((st) => st.mutate)
  const [pick, setPick] = useState<string[]>([])
  const cols = project.data.columns.filter((c) => c !== project.data.photoColumn)
  const make = () => {
    const { width: W, height: H } = project.spec
    const n = pick.length
    const slot = (H * 0.8) / n
    mutate((p) => {
      const ordered = cols.filter((c) => pick.includes(c))
      ordered.forEach((c, i) => {
        const big = s.detect.nameColumn.test(c)
        const t = newText(W, H, `{${c}}`)
        t.name = c
        t.h = Math.max(4, slot * 0.9)
        t.y = H * 0.1 + i * slot + (slot - t.h) / 2
        t.fontSize = big ? Math.min(32, Math.round(t.h * 2)) : Math.min(14, Math.round(t.h * 1.4))
        t.fontWeight = big ? 700 : 400
        p.faces[0].elements.push(t)
      })
    })
    setPick([])
    useStore.getState().setUI({ step: 2, faceIndex: 0, selected: [] })
  }
  return (
    <Section title={s.data.quickBoxes}>
      <p className="text-[11px] leading-snug text-muted">{s.data.quickBoxesHint}</p>
      <div className="grid grid-cols-2 gap-x-2">
        {cols.map((c) => (
          <Check key={c} checked={pick.includes(c)} onChange={(v) => setPick(v ? [...pick, c] : pick.filter((x) => x !== c))} label={c} />
        ))}
      </div>
      <Button size="sm" disabled={!pick.length} onClick={make}>
        {s.data.makeBoxes}
      </Button>
    </Section>
  )
}

function Photos() {
  const data = useStore((st) => st.project.data)
  const mutate = useStore((st) => st.mutate)
  const [busy, setBusy] = useState(false)
  const col = data.photoColumn
  const stats = useMemo(() => {
    if (!col) return null
    const missing: string[] = []
    let matched = 0
    for (const r of data.rows) {
      const v = r[col]
      if (v && data.photos[normalizeFileKey(v)]) matched++
      else missing.push(v || s.data.emptyCell)
    }
    return { matched, missing }
  }, [data, col])

  const upload = async (files: File[]) => {
    setBusy(true)
    try {
      const imgs = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name))
      const assets: Asset[] = []
      for (const f of imgs) {
        try {
          assets.push(await importImageFile(f, 900))
        } catch {
          /* skip unreadable files */
        }
      }
      mutate((p) => {
        for (const a of assets) {
          const key = normalizeFileKey(a.name)
          const old = p.data.photos[key]
          if (old) delete p.assets[old]
          p.assets[a.id] = a
          p.data.photos[key] = a.id
        }
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={s.data.photos}>
      <p className="text-[11px] leading-snug text-muted">{s.data.photosHint}</p>
      <div>
        <span className="mb-1 block text-xs text-muted">{s.data.photoColumn}</span>
        <Select
          value={col ?? ''}
          onChange={(v) => mutate((p) => void (p.data.photoColumn = v || null))}
          options={[{ value: '', label: s.common.none }, ...data.columns.map((c) => ({ value: c, label: c }))]}
        />
      </div>
      {col && (
        <>
          <div className="flex gap-2">
            <FilePick size="sm" multiple accept="image/*" onFiles={upload}>
              {s.data.uploadPhotos}
            </FilePick>
            <FilePick size="sm" directory onFiles={upload}>
              {s.data.uploadFolder}
            </FilePick>
          </div>
          {busy && <p className="text-xs text-muted">…</p>}
          {stats && (
            <>
              <p className="text-xs">{s.data.photoStats(stats.matched, data.rows.length)}</p>
              {stats.missing.length > 0 && stats.missing.length < data.rows.length && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-muted">
                    {s.data.photoMissing} ({stats.missing.length})
                  </summary>
                  <div className="mt-1 max-h-32 overflow-auto font-mono text-[11px] text-muted">{stats.missing.join(', ')}</div>
                </details>
              )}
            </>
          )}
        </>
      )}
    </Section>
  )
}
