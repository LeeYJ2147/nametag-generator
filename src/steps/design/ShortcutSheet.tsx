// Keyboard shortcut sheet: a calm, grouped list of keys (opened from the canvas bar or with "?").
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { s } from '../../i18n'
import { useStore } from '../../store/useStore'

function Key({ k }: { k: string }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line bg-surface px-1.5 font-sans text-[12px] font-medium text-sub shadow-[0_1px_0_rgba(0,0,0,0.06)]">
      {k}
    </kbd>
  )
}

export function ShortcutSheet() {
  const open = useStore((st) => st.ui.shortcuts)
  const setUI = useStore((st) => st.setUI)

  useEffect(() => {
    if (!open) return
    // capture so Esc closes the sheet without also clearing the selection
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault()
        e.stopPropagation()
        setUI({ shortcuts: false })
      }
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [open, setUI])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10 p-6 backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && setUI({ shortcuts: false })}>
      <div role="dialog" aria-label={s.design.shortcuts} className="max-h-full w-full max-w-2xl overflow-auto rounded-3xl bg-surface/90 px-8 pt-6 pb-7 shadow-2xl ring-1 ring-black/5 backdrop-blur-xl">
        <h2 className="mb-4 text-[15px] font-bold">{s.design.shortcuts}</h2>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {s.design.shortcutGroups.map((g) => (
            <section key={g.title}>
              <h3 className="mb-1.5 text-[12px] font-semibold text-muted">{g.title}</h3>
              <ul>
                {g.items.map(([label, keys]) => (
                  <li key={label} className="flex h-8 items-center justify-between gap-4 text-[13px]">
                    <span className="text-ink">{label}</span>
                    <span className="flex shrink-0 gap-1">
                      {keys.map((k) => (
                        <Key key={k} k={k} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
