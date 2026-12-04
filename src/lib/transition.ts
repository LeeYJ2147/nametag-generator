// Soft cross-fade for big screen changes (intro ↔ work screens, language).
// The browser keeps a picture of the old screen and fades it into the new one; browsers without
// support simply switch. index.css sets how long the fade takes.
import { flushSync } from 'react-dom'

export function smoothly(change: () => void) {
  if (typeof document === 'undefined' || !document.startViewTransition) {
    change()
    return
  }
  // the change is drawn at once inside the fade (waiting for a frame here would freeze the screen)
  document.startViewTransition(() => flushSync(change))
}
