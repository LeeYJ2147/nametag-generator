import { useEffect, useSyncExternalStore } from 'react'
import { decodeAll, imagesVersion, subscribeImages } from './assets'
import { fontsVersion, loadFont, subscribeFonts } from './fonts'
import { collectNeeds } from './render'
import type { Face, Project, Row } from '../model/types'

/** re-render when a font or image finishes loading */
export function useLoadTick(): string {
  const f = useSyncExternalStore(subscribeFonts, fontsVersion)
  const i = useSyncExternalStore(subscribeImages, imagesVersion)
  return `${f}.${i}`
}

/** start loading what these faces need for these rows */
export function usePreload(project: Project, faces: Face[], rows: (Row | null)[]) {
  useEffect(() => {
    const needs = collectNeeds(faces, project, rows)
    needs.fonts.forEach((f) => void loadFont(f.family, f.weight, project.customFonts))
    void decodeAll(project.assets, needs.images)
  }, [project, faces, rows])
}

const NARROW = '(max-width: 767px)'
const narrowNow = () => typeof matchMedia !== 'undefined' && matchMedia(NARROW).matches
const onNarrow = (cb: () => void) => {
  if (typeof matchMedia === 'undefined') return () => {}
  const m = matchMedia(NARROW)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}
/** true on a phone-width screen (under 768px), where the panels stack top to bottom instead of side by side */
export function useNarrow(): boolean {
  return useSyncExternalStore(onNarrow, narrowNow, () => false)
}

export function useKey(handler: (e: KeyboardEvent) => void, deps: unknown[]) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      handler(e)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
