/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath } from 'node:url'
import { seoPages } from './scripts/seo-pages'

// The site's address. When a domain is connected, change only this line (keep the / at the end):
// search engines, link previews, the language pages, robots.txt and sitemap.xml all take it from here
// (scripts/seo-pages.ts).
const SITE_URL = 'https://leeyj2147.github.io/nametag-generator/'

// `vite build --mode offline` produces one self-contained HTML file
// (dist-offline/index.html) that works from a USB stick or shared drive.
export default defineConfig(({ mode }) => {
  const offline = mode === 'offline'
  return {
    base: './',
    plugins: [react(), tailwindcss(), seoPages(SITE_URL, offline), ...(offline ? [viteSingleFile()] : [])],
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
