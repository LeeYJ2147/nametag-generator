// Light / dark screen. The choice is remembered in this browser; with no choice yet it follows the computer.
// index.html sets the class before the page paints, so there is no white flash.
import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
const EVENT = 'nametag-theme-applied'
const KEY = 'nametag-theme'

export function initialTheme(): Theme {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) return 'dark'
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    // storage blocked
  }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(t: Theme) {
  const root = document.documentElement
  if (root.classList.contains('dark') !== (t === 'dark')) {
    // every color changes together (hover fades on buttons are held off so nothing lags behind)
    const flip = () => {
      root.classList.add('theme-switching')
      root.classList.toggle('dark', t === 'dark')
      window.dispatchEvent(new Event(EVENT)) // canvases repaint with the new colors…
      return new Promise<void>((r) => requestAnimationFrame(() => r())) // …before the new screen is captured
    }
    const done = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')))
    // the whole screen fades softly from old to new (index.css sets the length); older browsers just switch
    if (document.startViewTransition) document.startViewTransition(flip).finished.finally(done)
    else void flip().then(done)
  }
  try {
    localStorage.setItem(KEY, t)
  } catch {
    // storage blocked: still switches for this visit
  }
}

/** current value of a theme color, for drawing on canvases */
export const themeColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** true once the dark colors are really on the page (later than the switch itself, because of the fade);
 *  canvases redraw on this so they never paint with the old colors */
export function useDarkApplied() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb)
      return () => window.removeEventListener(EVENT, cb)
    },
    () => document.documentElement.classList.contains('dark'),
  )
}
