import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { SWATCHES } from '../model/presets'
import { s } from '../i18n'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'default' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  active?: boolean
}

export function Button({ variant = 'default', size = 'md', active, className, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded border whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
        size === 'sm' ? 'h-7 px-2 text-xs' : 'h-8 px-3',
        variant === 'primary' && 'bg-accent border-accent text-white hover:bg-[#194f9f]',
        variant === 'default' && (active ? 'bg-accent-soft border-accent text-accent' : 'bg-white border-line hover:border-[#c5c9ce]'),
        variant === 'ghost' && (active ? 'bg-accent-soft border-transparent text-accent' : 'border-transparent hover:bg-panel'),
        variant === 'danger' && 'bg-white border-line text-[#b42318] hover:border-[#b42318]',
        className,
      )}
    />
  )
}

export function Field({ label, children, hint, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-muted">{hint}</span>}
    </label>
  )
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('flex items-end gap-2', className)}>{children}</div>
}

const inputCls = 'h-8 w-full rounded border border-line bg-white px-2 outline-none focus:border-accent'

/** number input that commits on blur / Enter so typing "1" on the way to "12" does not jump around */
export function NumInput({
  value,
  onChange,
  step = 1,
  min,
  max,
  unit,
  className,
  disabled,
  precision = 2,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  unit?: string
  className?: string
  disabled?: boolean
  precision?: number
}) {
  const fmt = (v: number) => String(+v.toFixed(precision))
  const [text, setText] = useState(fmt(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(fmt(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const commit = (t: string) => {
    const n = parseFloat(t.replace(',', '.'))
    if (Number.isNaN(n)) return setText(fmt(value))
    let v = n
    if (min !== undefined) v = Math.max(min, v)
    if (max !== undefined) v = Math.min(max, v)
    setText(fmt(v))
    if (v !== value) onChange(v)
  }
  return (
    <div className={cx('relative', className)}>
      <input
        className={cx(inputCls, unit && 'pr-8', 'tabular-nums')}
        value={text}
        disabled={disabled}
        inputMode="decimal"
        onFocus={(e) => {
          focused.current = true
          e.target.select()
        }}
        onBlur={(e) => {
          focused.current = false
          commit(e.target.value)
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value)
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)
            commit(String((parseFloat(text) || 0) + d))
          }
        }}
      />
      {unit && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted">{unit}</span>}
    </div>
  )
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />
}

export function Select<T extends string | number>({
  value,
  onChange,
  options,
  className,
  disabled,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; disabled?: boolean }[]
  className?: string
  disabled?: boolean
}) {
  return (
    <select
      className={cx(inputCls, 'pr-6', className)}
      value={String(value)}
      disabled={disabled}
      onChange={(e) => {
        const o = options.find((x) => String(x.value) === e.target.value)
        if (o) onChange(o.value)
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  onStart,
  format,
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  label: string
  onStart?: () => void
  format?: (v: number) => string
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span>
        <button type="button" className="tabular-nums hover:text-ink" title={s.common.resetToZero} onDoubleClick={() => onChange(min < 0 ? 0 : min)}>
          {format ? format(value) : value}
        </button>
      </div>
      <input
        type="range"
        className="w-full accent-[#1f5fbf]"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onDoubleClick={() => onChange(min < 0 ? 0 : min)}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  )
}

export function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 py-0.5">
      <input type="checkbox" className="mt-0.5 accent-[#1f5fbf]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-[11px] leading-snug text-muted">{hint}</span>}
      </span>
    </label>
  )
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; title?: string }[]
  className?: string
}) {
  return (
    <div className={cx('inline-flex rounded border border-line bg-white p-0.5', className)}>
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx('h-7 flex-1 rounded-sm px-2 text-xs whitespace-nowrap', o.value === value ? 'bg-ink text-white' : 'hover:bg-panel')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ColorInput({
  value,
  onChange,
  allowNone,
  onStart,
}: {
  value: string | null
  onChange: (v: string | null) => void
  allowNone?: boolean
  onStart?: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const [text, setText] = useState(value ?? '')
  useEffect(() => setText(value ?? ''), [value])
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <div className="flex h-8 items-center gap-1.5 rounded border border-line bg-white pr-1 pl-1">
        <button
          type="button"
          className={cx('h-6 w-6 shrink-0 rounded-sm border border-line', !value && 'checker')}
          style={value ? { background: value } : undefined}
          onClick={() => setOpen(!open)}
          aria-label={s.common.pickColor}
        />
        <input
          className="min-w-0 flex-1 bg-transparent text-xs uppercase tabular-nums outline-none"
          value={text}
          placeholder={allowNone ? s.common.none : ''}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const t = text.trim()
            if (!t && allowNone) return onChange(null)
            const v = t.startsWith('#') ? t : '#' + t
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toLowerCase())
            else if (/^#[0-9a-f]{3}$/i.test(v)) onChange(('#' + [...v.slice(1)].map((c) => c + c).join('')).toLowerCase())
            else setText(value ?? '')
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </div>
      {open && (
        <div className="absolute z-30 mt-1 w-56 rounded border border-line bg-white p-2 shadow-lg">
          <div className="grid grid-cols-5 gap-1.5">
            {SWATCHES.map((c) => (
              <button
                type="button"
                key={c}
                className={cx('h-7 rounded-sm border', c === value ? 'border-accent ring-1 ring-accent' : 'border-line')}
                style={{ background: c }}
                onClick={() => {
                  onStart?.()
                  onChange(c)
                }}
                aria-label={c}
              />
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="color"
              className="h-7 w-10 cursor-pointer rounded-sm border border-line bg-white p-0"
              value={value ?? '#ffffff'}
              onPointerDown={onStart}
              onChange={(e) => onChange(e.target.value)}
            />
            <span className="text-xs text-muted">{s.common.customColor}</span>
            {allowNone && (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => (onChange(null), setOpen(false))}>
                {s.common.none}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function Section({ title, children, actions, className }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={cx('border-b border-line px-4 py-3', className)}>
      {(title || actions) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-ink">{title}</h3>
          {actions}
        </div>
      )}
      <div className="space-y-2.5">{children}</div>
    </section>
  )
}

export function Modal({ title, children, onClose, footer, wide }: { title: ReactNode; children: ReactNode; onClose: () => void; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-6" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('flex max-h-full w-full flex-col rounded-md bg-white shadow-xl', wide ? 'max-w-3xl' : 'max-w-md')}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" className="text-muted hover:text-ink" onClick={onClose} aria-label={s.common.close}>
            ✕
          </button>
        </div>
        <div className="overflow-auto px-4 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' }) {
  return (
    <div
      className={cx(
        'rounded border px-3 py-2 text-xs leading-relaxed',
        tone === 'info' && 'border-line bg-panel text-muted',
        tone === 'warn' && 'border-[#f0d9a8] bg-[#fdf8ec] text-[#7a5a12]',
        tone === 'error' && 'border-[#f3c3bd] bg-[#fdf1ef] text-[#9b2c1f]',
      )}
    >
      {children}
    </div>
  )
}

export function FilePick({
  accept,
  multiple,
  onFiles,
  children,
  variant = 'default',
  size,
  directory,
}: {
  accept?: string
  multiple?: boolean
  onFiles: (f: File[]) => void
  children: ReactNode
  variant?: BtnProps['variant']
  size?: BtnProps['size']
  directory?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant={variant} size={size} onClick={() => ref.current?.click()}>
        {children}
      </Button>
      <input
        ref={ref}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        {...(directory ? { webkitdirectory: '' } : {})}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </>
  )
}

export { cx }
