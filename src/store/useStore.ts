import { create } from 'zustand'
import { initialTheme, type Theme } from '../lib/theme'
import { produce } from 'immer'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import { newProject } from '../model/defaults'
import type { El, Face, Project } from '../model/types'
import { migrate } from '../lib/projectFile'

export type Step = 0 | 1 | 2 | 3 | 4

export interface UIState {
  step: Step
  faceIndex: number
  selected: string[]
  previewRow: number
  /** dragging inside an image frame moves the picture instead of the frame */
  panImage: boolean
  zoom: number | 'fit'
  notice: string | null
  /** design step: show the finished look without editing marks */
  preview: boolean
  /** design step: which tool panel is open on the left */
  tool: Tool
  /** design step: left tool panel and right inspector shown or folded away */
  panelOpen: boolean
  inspectorOpen: boolean
  /** design step: keyboard shortcut sheet shown */
  shortcuts: boolean
  /** design preview: one face at a time (flip) or both side by side */
  previewLayout: 'flip' | 'side'
  editLayout: 'one' | 'side'
  /** intro page shown instead of the steps */
  home: boolean
  /** light or dark screen */
  theme: Theme
  /** how-to popup: closed, or open at this slide */
  tutorial: false | number
}

export type Tool = 'template' | 'text' | 'shape' | 'image' | 'photo' | 'qr' | 'layers'

interface Store {
  project: Project
  ui: UIState
  past: Project[]
  future: Project[]
  /** change the project. `history: false` skips the undo stack (used while dragging) */
  mutate: (fn: (p: Project) => void, opts?: { history?: boolean; coalesce?: string }) => void
  /** call once when a drag starts, then mutate with history:false */
  checkpoint: () => void
  undo: () => void
  redo: () => void
  setUI: (p: Partial<UIState>) => void
  load: (p: Project) => void
}

const HISTORY = 80
const PANELS_KEY = 'nametag-panels'

/** folded panels are remembered in this browser; narrow screens start with the tool panel folded */
function initialPanels(): { panelOpen: boolean; inspectorOpen: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(PANELS_KEY) ?? 'null')
    if (saved && typeof saved.panelOpen === 'boolean') return { panelOpen: saved.panelOpen, inspectorOpen: saved.inspectorOpen !== false }
  } catch {
    /* ignore */
  }
  return { panelOpen: typeof window === 'undefined' || window.innerWidth >= 1200, inspectorOpen: true }
}

export function savePanels(ui: { panelOpen: boolean; inspectorOpen: boolean }) {
  try {
    localStorage.setItem(PANELS_KEY, JSON.stringify({ panelOpen: ui.panelOpen, inspectorOpen: ui.inspectorOpen }))
  } catch {
    /* private mode etc. */
  }
}
let lastCoalesce: { key: string; at: number } | null = null

export const useStore = create<Store>((set, get) => ({
  project: newProject(),
  ui: { step: 0, faceIndex: 0, selected: [], previewRow: 0, panImage: false, zoom: 'fit', notice: null, preview: false, tool: 'text', shortcuts: false, previewLayout: 'flip', editLayout: 'one', home: true, tutorial: false, theme: initialTheme(), ...initialPanels() },
  past: [],
  future: [],

  mutate: (fn, opts = {}) => {
    const { project, past } = get()
    const next = produce(project, fn)
    if (next === project) return
    let record = opts.history !== false
    if (record && opts.coalesce) {
      const now = Date.now()
      if (lastCoalesce && lastCoalesce.key === opts.coalesce && now - lastCoalesce.at < 800) record = false
      lastCoalesce = { key: opts.coalesce, at: now }
    } else if (record) lastCoalesce = null
    set({
      project: next,
      past: record ? [...past.slice(-HISTORY + 1), project] : past,
      future: record ? [] : get().future,
    })
  },

  checkpoint: () => {
    const { project, past } = get()
    lastCoalesce = null
    set({ past: [...past.slice(-HISTORY + 1), project], future: [] })
  },

  undo: () => {
    const { past, project, future } = get()
    if (!past.length) return
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future].slice(0, HISTORY) })
  },

  redo: () => {
    const { past, project, future } = get()
    if (!future.length) return
    set({ project: future[0], future: future.slice(1), past: [...past, project] })
  },

  setUI: (p) => set({ ui: { ...get().ui, ...p } }),

  load: (p) =>
    set({
      project: p,
      past: [],
      future: [],
      ui: { ...get().ui, step: Math.min(get().ui.step, p.progress) as Step, faceIndex: 0, selected: [], previewRow: 0, panImage: false, preview: false },
    }),
}))

// ---- helpers -------------------------------------------------------------

export const currentFace = (s: { project: Project; ui: UIState }): Face =>
  s.project.faces[Math.min(s.ui.faceIndex, s.project.faces.length - 1)]

export function updateElement(faceId: string, elId: string, fn: (el: El) => void, opts?: { history?: boolean; coalesce?: string }) {
  useStore.getState().mutate((p) => {
    const f = p.faces.find((x) => x.id === faceId)
    const el = f?.elements.find((e) => e.id === elId)
    if (el) fn(el)
  }, opts)
}

// ---- autosave (IndexedDB, survives closing the tab) -----------------------

const AUTOSAVE_KEY = 'nametag-autosave-v1'
let saveTimer: number | undefined

export async function restoreAutosave(): Promise<boolean> {
  try {
    const raw = await idbGet(AUTOSAVE_KEY)
    if (!raw) return false
    useStore.getState().load(migrate(raw))
    return true
  } catch {
    return false
  }
}

/** write the project to the browser right away (e.g. before a reload) */
export function saveNow() {
  window.clearTimeout(saveTimer)
  return idbSet(AUTOSAVE_KEY, useStore.getState().project).catch(() => {})
}

export function startAutosave() {
  let prev = useStore.getState().project
  return useStore.subscribe((s) => {
    if (s.project === prev) return
    prev = s.project
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => {
      idbSet(AUTOSAVE_KEY, useStore.getState().project).catch(() => {})
    }, 800)
  })
}
