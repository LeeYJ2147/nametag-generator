// Search engines and link previews: one page per language.
//
// The Korean page is the site's main address; every other language also gets its own address
// (…/en/, …/ja/ …) with the title, description and intro text in that language, so search engines
// can show each country its own page. The app on those pages starts in that language.
// All text comes from the language files (src/i18n/*.ts): `app.docTitle`, `app.steps`, `home.*` and `seo.*`.
// It also writes robots.txt, sitemap.xml and llms.txt (a plain-text summary that AI search and agents read).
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

// [language code, text, Facebook/Kakao locale, language name in its own language]. The first one is the main page.
const PAGES: [string, Strings, string, string][] = [
  ['ko', ko, 'ko_KR', '한국어'],
  ['en', en, 'en_US', 'English'],
  ['zh-Hans', zhHans, 'zh_CN', '简体中文'],
  ['zh-Hant', zhHant, 'zh_TW', '繁體中文'],
  ['ja', ja, 'ja_JP', '日本語'],
  ['es', es, 'es_ES', 'Español'],
  ['pt', pt, 'pt_BR', 'Português'],
  ['de', de, 'de_DE', 'Deutsch'],
  ['fr', fr, 'fr_FR', 'Français'],
  ['it', it, 'it_IT', 'Italiano'],
  ['ru', ru, 'ru_RU', 'Русский'],
  ['ar', ar, 'ar_AR', 'العربية'],
  ['tr', tr, 'tr_TR', 'Türkçe'],
]
const MAIN = PAGES[0][0]

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const json = (v: object) => `<script type="application/ld+json">${JSON.stringify(v).replace(/</g, '\\u003c')}</script>`
// the offline version (built by `npm run build:offline`, deployed next to the site by .github/workflows/deploy.yml)
const OFFLINE_FILE = 'nametag-offline.html'

export function seoPages(site: string, offline: boolean): Plugin {
  const url = (id: string) => (id === MAIN ? site : `${site}${id}/`)
  const offlineUrl = `${site}${OFFLINE_FILE}`

  function head(id: string, t: Strings, locale: string) {
    const title = esc(t.app.docTitle)
    const description = esc(t.seo.description)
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
      featureList: t.seo.features,
    }
    const faq = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      inLanguage: id,
      mainEntity: t.seo.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    }
    // the steps, for answers to "how do I make name tags from a list" (AI Overviews and Gemini read these)
    const howTo = {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: t.home.stepsTitle,
      inLanguage: id,
      tool: { '@type': 'HowToTool', name: t.app.brand.join('') },
      step: t.app.steps.map((name, i) => ({ '@type': 'HowToStep', position: i + 1, name, text: t.app.stepHints[i] })),
    }
    // the site name and logo search results show next to the address (read from the main page only)
    const site_ = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: t.app.brand.join(''),
      alternateName: 'NameFill',
      url: site,
    }
    const org = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: t.app.brand.join(''),
      url: site,
      logo: `${site}icon-512.png`,
    }
    return [
      // pages in a language folder load the app's files from the main folder
      id === MAIN ? '' : '<base href="../" />',
      `<title>${title}</title>`,
      `<meta name="description" content="${description}" />`,
      // lets search engines quote long passages and show the large preview image (AI answers quote whole FAQ answers)
      '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />',
      `<link rel="canonical" href="${url(id)}" />`,
      ...alternates,
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${esc(t.app.brand.join(''))}" />`,
      `<meta property="og:locale" content="${locale}" />`,
      `<meta property="og:url" content="${url(id)}" />`,
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:image" content="${image}" />`,
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      `<meta property="og:image:alt" content="${esc(t.seo.imageAlt)}" />`,
      // X, Discord, Slack and others read these; some ignore the og: tags above
      '<meta name="twitter:card" content="summary_large_image" />',
      `<meta name="twitter:title" content="${title}" />`,
      `<meta name="twitter:description" content="${description}" />`,
      `<meta name="twitter:image" content="${image}" />`,
      `<meta name="twitter:image:alt" content="${esc(t.seo.imageAlt)}" />`,
      id === MAIN ? json(site_) : '',
      id === MAIN ? json(org) : '',
      json(app),
      json(faq),
      json(howTo),
    ]
      .filter(Boolean)
      .join('\n    ')
  }

  // read by search engines and AI crawlers that don't run scripts; the app replaces it as soon as it starts.
  // Plain fact sentences on purpose: they are what search results and AI answers quote.
  function body(id: string, t: Strings) {
    // the offline file's name, wherever a sentence mentions it, becomes a link to it
    const text = (v: string) => esc(v).replaceAll(OFFLINE_FILE, `<a href="${offlineUrl}">${OFFLINE_FILE}</a>`)
    const steps = t.app.steps.map((name, i) => `<li>${esc(name)}: ${esc(t.app.stepHints[i])}</li>`).join('')
    const features = t.seo.features.map((f) => `<li>${text(f)}</li>`).join('')
    const faq = t.seo.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${text(a)}</p>`).join('')
    const langs = PAGES.map(([l, , , name]) =>
      l === id ? `<li>${esc(name)}</li>` : `<li><a href="${url(l)}" hreflang="${l}" lang="${l}">${esc(name)}</a></li>`,
    ).join('')
    return [
      '<main id="page-text">',
      `<h1>${esc(t.home.title).replace(/\n/g, '<br />')}</h1>`,
      `<p>${esc(t.home.sub.join(''))}</p>`,
      `<p>${esc(t.seo.about)}</p>`,
      `<h2>${esc(t.seo.featuresTitle)}</h2>`,
      `<ul>${features}</ul>`,
      `<h2>${esc(t.home.stepsTitle)}</h2>`,
      `<ol>${steps}</ol>`,
      `<h2>${esc(t.seo.faqTitle)}</h2>`,
      faq,
      `<h2>${esc(t.home.language)}</h2>`,
      `<ul>${langs}</ul>`,
      '</main>',
    ].join('\n        ')
  }

  // https://llmstxt.org — what AI search engines and agents read first to learn what the site is.
  // English first, then the Korean main page's own words, then every language page.
  function llms() {
    const section = (t: Strings) => [
      ...t.seo.features.map((f) => `- ${f}`),
      '',
      `### ${t.home.stepsTitle}`,
      '',
      ...t.app.steps.map((name, i) => `${i + 1}. ${name}: ${t.app.stepHints[i]}`),
      '',
      `### ${t.seo.faqTitle}`,
      '',
      ...t.seo.faq.flatMap(([q, a]) => [`**${q}**`, a, '']),
    ]
    return [
      `# ${en.app.name} (${ko.app.name})`,
      '',
      `> ${en.seo.description}`,
      '',
      ko.seo.description,
      '',
      `- Website: ${site}`,
      `- Offline version (one HTML file, works without internet): ${offlineUrl}`,
      '- Price: free, no sign-up, no watermark',
      '- Privacy: 100% client-side; spreadsheets and photos never leave the browser',
      '',
      '## English',
      '',
      ...section(en),
      '## 한국어',
      '',
      ...section(ko),
      '## Pages',
      '',
      ...PAGES.map(([l, t, , name]) => `- [${name}](${url(l)}): ${t.app.docTitle}`),
      `- [Offline version](${offlineUrl})`,
      '',
    ].join('\n')
  }

  const fill = (html: string, [id, t, locale]: [string, Strings, string, string]) =>
    html
      .replace(/<!--seo-head-->[\s\S]*?<!--\/seo-head-->/, `<!--seo-head-->\n    ${head(id, t, locale)}\n    <!--/seo-head-->`)
      .replace(/<!--seo-body-->[\s\S]*?<!--\/seo-body-->/, `<!--seo-body-->\n        ${body(id, t)}\n        <!--/seo-body-->`)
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
      // open to every crawler, AI search bots (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot …) included
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n` })
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llms() })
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
