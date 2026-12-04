// Sun / moon button that switches between the light and dark screen.
import { useEffect } from 'react'
import { Moon, Sun } from 'lucide-react'
import { s } from '../i18n'
import { useStore } from '../store/useStore'
import { applyTheme } from '../lib/theme'
import { IconButton } from './ui'

export function ThemeToggle() {
  const theme = useStore((st) => st.ui.theme)
  const setUI = useStore((st) => st.setUI)
  const dark = theme === 'dark'
  return (
    <IconButton label={dark ? s.app.toLight : s.app.toDark} onClick={() => setUI({ theme: dark ? 'light' : 'dark' })}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </IconButton>
  )
}

/** keeps the page's class in step with the chosen theme */
export function useThemeClass() {
  const theme = useStore((st) => st.ui.theme)
  useEffect(() => applyTheme(theme), [theme])
}
