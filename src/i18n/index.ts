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
function pick(): string {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && saved in languages) return saved
  } catch {
    // storage blocked: fall back to Korean
  }
  return 'ko'
}

export const lang = pick()
export const s: Strings = languages[lang].strings

if (typeof document !== 'undefined') {
  document.documentElement.lang = lang
  document.title = s.app.docTitle
}

/** switch language: remembered in this browser, applied by reloading (work is autosaved first) */
export function setLang(id: string, beforeReload?: () => Promise<unknown>) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    return
  }
  Promise.resolve(beforeReload?.()).finally(() => location.reload())
}
