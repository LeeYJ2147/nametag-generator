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
  quiet(document.startViewTransition(() => flushSync(change)))
}

/** a fade the browser skips (tab in the background, another fade started) is fine: don't report it as an error */
export function quiet(t: ViewTransition) {
  const ignore = () => {}
  t.ready.catch(ignore)
  t.updateCallbackDone.catch(ignore)
  return t.finished.catch(ignore)
}
