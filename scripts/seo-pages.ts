// Search engines and link previews: one page per language.
//
// The Korean page is the site's main address; every other language also gets its own address
// (…/en/, …/ja/ …) with the title, description and intro text in that language, so search engines
// can show each country its own page. The app on those pages starts in that language.
// All text comes from the language files (src/i18n/*.ts): `app.docTitle`, `home.*` and `seo.*`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import type { Strings } from '../src/i18n/ko'
import { ko } from '../src/i18n/ko'
import { en } from '../src/i18n/en'
import { zhHans } from '../src/i18n/zhHans'
import { zhHant } from '../src/i18n/zhHant'
import { ja } from '../src/i18n/ja'
import { es } from '../src/i18n/es'
import { pt } from '../src/i18n/pt'
import { de } from '../src/i18n/de'
import { fr } from '../src/i18n/fr'
import { it } from '../src/i18n/it'
import { ru } from '../src/i18n/ru'
import { ar } from '../src/i18n/ar'
import { tr } from '../src/i18n/tr'

// [language code, text, Facebook/Kakao locale]. The first one is the main page.
const PAGES: [string, Strings, string][] = [
  ['ko', ko, 'ko_KR'],
  ['en', en, 'en_US'],
  ['zh-Hans', zhHans, 'zh_CN'],
  ['zh-Hant', zhHant, 'zh_TW'],
  ['ja', ja, 'ja_JP'],
  ['es', es, 'es_ES'],
  ['pt', pt, 'pt_BR'],
  ['de', de, 'de_DE'],
  ['fr', fr, 'fr_FR'],
  ['it', it, 'it_IT'],
  ['ru', ru, 'ru_RU'],
  ['ar', ar, 'ar_AR'],
  ['tr', tr, 'tr_TR'],
]
const MAIN = PAGES[0][0]

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function seoPages(site: string, offline: boolean): Plugin {
  const url = (id: string) => (id === MAIN ? site : `${site}${id}/`)

  function head(id: string, t: Strings, locale: string) {
    const image = `${site}${id === 'ko' ? 'og.png' : 'og-en.png'}`
    const alternates = PAGES.map(([l]) => `<link rel="alternate" hreflang="${l}" href="${url(l)}" />`)
    alternates.push(`<link rel="alternate" hreflang="x-default" href="${url(MAIN)}" />`)
    const app = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: t.app.brand.join(''),
      alternateName: 'NameFill',
      url: url(id),
      image,
      description: t.seo.description,
      inLanguage: id,
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Web',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    }
    return [
      // pages in a language folder load the app's files from the main folder
      id === MAIN ? '' : '<base href="../" />',
      `<title>${esc(t.app.docTitle)}</title>`,
      `<meta name="description" content="${esc(t.seo.description)}" />`,
      `<link rel="canonical" href="${url(id)}" />`,
      ...alternates,
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${esc(t.app.brand.join(''))}" />`,
      `<meta property="og:locale" content="${locale}" />`,
      `<meta property="og:url" content="${url(id)}" />`,
      `<meta property="og:title" content="${esc(t.app.docTitle)}" />`,
      `<meta property="og:description" content="${esc(t.seo.description)}" />`,
      `<meta property="og:image" content="${image}" />`,
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      `<meta property="og:image:alt" content="${esc(t.seo.imageAlt)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
      `<script type="application/ld+json">${JSON.stringify(app).replace(/</g, '\\u003c')}</script>`,
    ]
      .filter(Boolean)
      .join('\n    ')
  }

  // read by search engines that don't run scripts; the app replaces it as soon as it starts
  function body(t: Strings) {
    const steps = t.app.steps.map((name, i) => `<li>${esc(name)}: ${esc(t.app.stepHints[i])}</li>`).join('')
    return [
      '<main id="page-text">',
      `<h1>${esc(t.home.title).replace(/\n/g, '<br />')}</h1>`,
      `<p>${esc(t.home.sub.join(''))}</p>`,
      `<p>${esc(t.seo.about)}</p>`,
      `<h2>${esc(t.home.stepsTitle)}</h2>`,
      `<ol>${steps}</ol>`,
      '</main>',
    ].join('\n        ')
  }

  const fill = (html: string, [id, t, locale]: [string, Strings, string]) =>
    html
      .replace(/<!--seo-head-->[\s\S]*?<!--\/seo-head-->/, `<!--seo-head-->\n    ${head(id, t, locale)}\n    <!--/seo-head-->`)
      .replace(/<!--seo-body-->[\s\S]*?<!--\/seo-body-->/, `<!--seo-body-->\n        ${body(t)}\n        <!--/seo-body-->`)
      .replace(/<html lang="[^"]*"[^>]*>/, id === MAIN ? `<html lang="${id}">` : `<html lang="${id}" data-page-lang="${id}">`)

  let outDir = 'dist'
  return {
    name: 'seo-pages',
    configResolved(c) {
      outDir = c.build.outDir
    },
    transformIndexHtml: { order: 'pre', handler: (html) => fill(html, PAGES[0]) },
    generateBundle() {
      if (offline) return
      const today = new Date().toISOString().slice(0, 10)
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n` })
      const links = PAGES.map(([l]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${url(l)}"/>`).join('')
      const urls = PAGES.map(([l]) => `  <url><loc>${url(l)}</loc><lastmod>${today}</lastmod>${links}</url>`).join('\n')
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
      })
    },
    // the finished main page, copied once per language with that language's text
    writeBundle() {
      if (offline) return
      const main = readFileSync(join(outDir, 'index.html'), 'utf8')
      for (const page of PAGES.slice(1)) {
        mkdirSync(join(outDir, page[0]), { recursive: true })
        writeFileSync(join(outDir, page[0], 'index.html'), fill(main, page))
      }
    },
  }
}
