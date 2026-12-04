import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.DEV) {
  // handy for poking at state from the browser console while developing
  import('./store/useStore').then((m) => Object.assign(window, { __store: m.useStore }))
}
