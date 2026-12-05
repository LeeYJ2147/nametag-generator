import { useSyncExternalStore } from 'react'
import { ko, type Strings } from './ko'
import { en } from './en'
import { zhHans } from './zhHans'
import { zhHant } from './zhHant'
import { ja } from './ja'
import { es } from './es'
import { pt } from './pt'
import { de } from './de'
import { fr } from './fr'
import { it } from './it'
import { ru } from './ru'
import { ar } from './ar'
import { tr } from './tr'

// To add a language: copy en.ts, translate the values, and list it here (label in its own language).
// The id is the standard language code; it also tells the browser which fonts to use.
const languages: Record<string, { label: string; strings: Strings }> = {
  ko: { label: '한국어', strings: ko },
  en: { label: 'English', strings: en },
  'zh-Hans': { label: '简体中文', strings: zhHans },
  'zh-Hant': { label: '繁體中文', strings: zhHant },
  ja: { label: '日本語', strings: ja },
  es: { label: 'Español', strings: es },
  pt: { label: 'Português', strings: pt },
  de: { label: 'Deutsch', strings: de },
  fr: { label: 'Français', strings: fr },
  it: { label: 'Italiano', strings: it },
  ru: { label: 'Русский', strings: ru },
  ar: { label: 'العربية', strings: ar },
  tr: { label: 'Türkçe', strings: tr },
}
export const LANGS = Object.entries(languages).map(([id, l]) => ({ id, label: l.label }))

const KEY = 'nametag-lang'
function saved(): string | null {
  try {
    const v = localStorage.getItem(KEY)
    return v && v in languages ? v : null
  } catch {
    return null // storage blocked
  }
}
/** the language of the page's own address (…/en/, …/ja/): set on <html data-page-lang> by the build */
const pageLang = typeof document !== 'undefined' ? document.documentElement.dataset.pageLang : undefined

/** the first language the visitor's browser asks for that we have (search crawlers keep the page's own language) */
function browserLang(): string | null {
  if (typeof navigator === 'undefined' || /bot|crawl|spider|slurp|lighthouse/i.test(navigator.userAgent)) return null
  for (const want of navigator.languages ?? [navigator.language]) {
    const w = want.toLowerCase()
    const hit =
      w.startsWith('zh') ? (/(hant|tw|hk|mo)/.test(w) ? 'zh-Hant' : 'zh-Hans') : Object.keys(languages).find((id) => id === w.split('-')[0])
    if (hit) return hit
  }
  return null
}

/** a language page (…/en/) shows its language; otherwise the one picked before, else the browser's, else Korean */
function pick(): string {
  if (pageLang && pageLang in languages) return pageLang
  return saved() ?? browserLang() ?? 'ko'
}

type Bag = Record<string, unknown>
// only plain { } objects are walked; patterns (/…/), functions and the like are kept as they are
const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype
const copy = (v: unknown): unknown => (Array.isArray(v) ? v.map(copy) : isBag(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v)
/** make `into` hold `from`, keeping every object and list in place (code that kept a part of `s` sees the change too) */
function fillIn(into: Bag, from: Bag) {
  for (const k of Object.keys(into)) if (!(k in from)) delete into[k]
  for (const [k, v] of Object.entries(from)) {
    const cur = into[k]
    if (isBag(v) && isBag(cur)) fillIn(cur, v)
    else if (Array.isArray(v) && Array.isArray(cur)) cur.splice(0, cur.length, ...v.map(copy))
    else into[k] = copy(v)
  }
}

export let lang = pick()
/** the interface text in the chosen language. Always read it while drawing (s.app.save …), not once at load. */
export const s: Strings = copy(languages[lang].strings) as Strings

function applyDocument() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang
  document.title = s.app.docTitle
}
applyDocument()

const listeners = new Set<() => void>()

/** switch language on the spot (remembered in this browser) */
export function setLang(id: string) {
  if (!(id in languages) || id === lang) return
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // storage blocked: still switches for this visit
  }
  lang = id
  fillIn(s as unknown as Bag, languages[id].strings as unknown as Bag)
  applyDocument()
  listeners.forEach((f) => f())
}

/** the current language; components that call this redraw when it changes */
export function useLang() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => lang,
  )
}
