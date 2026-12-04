import { defaultSheet, defaultSpec, newProject } from '../model/defaults'
import type { Project } from '../model/types'

export const FILE_EXT = '.nametag'

/** fill in fields added in later versions so old files keep opening */
export function migrate(raw: unknown): Project {
  const p = raw as Partial<Project> & { app?: string }
  if (!p || typeof p !== 'object' || !Array.isArray(p.faces)) throw new Error('not a project file')
  const base = newProject()
  return {
    ...base,
    ...p,
    version: 1,
    data: { ...base.data, ...(p.data ?? {}) },
    spec: { ...defaultSpec(), ...(p.spec ?? {}) },
    sheet: { ...defaultSheet(), ...(p.sheet ?? {}), margin: { ...defaultSheet().margin, ...(p.sheet?.margin ?? {}) } },
    output: { ...base.output, ...(p.output ?? {}) },
    assets: p.assets ?? {},
    customFonts: p.customFonts ?? [],
    faces: p.faces,
    // files from before the guided steps existed open with every step available
    progress: typeof p.progress === 'number' ? p.progress : 4,
  }
}

/** strip the name list (and photos) when saving a reusable design */
export function withoutData(p: Project): Project {
  const photoIds = new Set(Object.values(p.data.photos))
  const assets = Object.fromEntries(Object.entries(p.assets).filter(([id]) => !photoIds.has(id)))
  return {
    ...p,
    data: { ...p.data, rows: [], photos: {}, sourceName: null },
    output: { ...p.output, excluded: [] },
    assets,
  }
}

/** drop images no element or photo refers to */
export function pruneAssets(p: Project): Project {
  const used = new Set<string>(Object.values(p.data.photos))
  for (const f of p.faces) for (const el of f.elements) if (el.type === 'image' && el.assetId) used.add(el.assetId)
  return { ...p, assets: Object.fromEntries(Object.entries(p.assets).filter(([id]) => used.has(id))) }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function saveProjectFile(p: Project, includeData: boolean) {
  const out = pruneAssets(includeData ? p : withoutData(p))
  const json = JSON.stringify({ app: 'nametag-generator', ...out })
  const safe = (p.name || 'nametag').replace(/[\/:*?"<>|]/g, '_')
  downloadBlob(new Blob([json], { type: 'application/json' }), safe + FILE_EXT)
}

export async function openProjectFile(file: File): Promise<Project> {
  const text = await file.text()
  return migrate(JSON.parse(text))
}
