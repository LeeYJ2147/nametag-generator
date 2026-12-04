/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath } from 'node:url'

// The site's address. When a domain is connected, change only this line (keep the / at the end):
// search engines, link previews, robots.txt and sitemap.xml all take it from here.
const SITE_URL = 'https://leeyj2147.github.io/nametag-generator/'

/** fills %SITE_URL% in index.html and writes robots.txt and sitemap.xml next to the site */
function seo(offline: boolean): Plugin {
  return {
    name: 'seo',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', SITE_URL) },
    generateBundle() {
      if (offline) return
      const today = new Date().toISOString().slice(0, 10)
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *
Allow: /

Sitemap: ${SITE_URL}sitemap.xml
` })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE_URL}</loc><lastmod>${today}</lastmod></url>
</urlset>
`,
      })
    },
  }
}

// `vite build --mode offline` produces one self-contained HTML file
// (dist-offline/index.html) that works from a USB stick or shared drive.
export default defineConfig(({ mode }) => {
  const offline = mode === 'offline'
  return {
    base: './',
    plugins: [react(), tailwindcss(), seo(offline), ...(offline ? [viteSingleFile()] : [])],
    publicDir: offline ? false : 'public',
    resolve: {
      alias: {
        '@offline-fonts': fileURLToPath(
          new URL(offline ? './src/lib/offlineFonts.offline.ts' : './src/lib/offlineFonts.online.ts', import.meta.url),
        ),
      },
    },
    define: { __OFFLINE__: JSON.stringify(offline) },
    build: {
      outDir: offline ? 'dist-offline' : 'dist',
      chunkSizeWarningLimit: 4000,
    },
    test: { environment: 'node' },
  }
})
