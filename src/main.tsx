import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

if (!__OFFLINE__) {
  // interface font; the offline file falls back to the system font
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = './fonts/ui/pretendardvariable-dynamic-subset.css'
  document.head.appendChild(link)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.DEV) {
  // handy for poking at state from the browser console while developing
  import('./store/useStore').then((m) => Object.assign(window, { __store: m.useStore }))
}
