import { useMemo, useState } from 'react'
import { FolderUp, ImageUp } from 'lucide-react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { FilePick, Field, Select } from './ui'
import { importImageFile } from '../lib/assets'
import { normalizeFileKey } from '../lib/template'
import type { Asset } from '../model/types'

/** pick the column holding photo file names and upload the photos (used in the list and design steps) */
export function PhotoSetup() {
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

  if (!data.columns.length) return <p className="text-[13px] text-muted">{s.data.photosNeedList}</p>

  return (
    <div className="space-y-3">
      <Field label={s.data.photoColumn} info={s.data.photosHint}>
        <Select
          value={col ?? ''}
          onChange={(v) => mutate((p) => void (p.data.photoColumn = v || null))}
          options={[{ value: '', label: s.data.photoColumnPick }, ...data.columns.map((c) => ({ value: c, label: c }))]}
        />
      </Field>
      {col && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <FilePick size="sm" multiple accept="image/*" onFiles={upload}>
              <ImageUp size={15} /> {s.data.uploadPhotos}
            </FilePick>
            <FilePick size="sm" directory onFiles={upload}>
              <FolderUp size={15} /> {s.data.uploadFolder}
            </FilePick>
          </div>
          {stats && (
            <div className="rounded-xl bg-panel px-3 py-2.5 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-sub">{busy ? s.data.photoBusy : s.data.photoMatched}</span>
                <span className="font-semibold tabular-nums">
                  {stats.matched} / {data.rows.length}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-2">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${data.rows.length ? (stats.matched / data.rows.length) * 100 : 0}%` }} />
              </div>
              {stats.missing.length > 0 && stats.matched > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[12px] text-muted">{s.data.photoMissing(stats.missing.length)}</summary>
                  <div className="mt-1 max-h-28 overflow-auto font-mono text-[11px] text-muted">{stats.missing.join(', ')}</div>
                </details>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
