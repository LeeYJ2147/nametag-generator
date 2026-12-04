import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Info, X } from 'lucide-react'
import { SWATCHES } from '../model/presets'
import { s } from '../i18n'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ---- tooltip ------------------------------------------------------------------

type Side = 'top' | 'bottom' | 'left' | 'right'

/** hover bubble rendered in a portal so scrolling panels never clip it.
 *  It is measured once shown, flipped to the other side if there is no room,
 *  then nudged so it always stays inside the window. */
export function Tip({ label, side = 'top', children, className, steady }: { label: ReactNode; side?: Side; children: ReactNode; className?: string; steady?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = () => {
    window.clearTimeout(timer.current)
    if (!label) return
    timer.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect()
      if (r) setAnchor(r)
    }, 280)
  }
  const hide = () => {
    window.clearTimeout(timer.current)
    setAnchor(null)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useLayoutEffect(() => {
    const b = bubble.current
    if (!anchor || !b) return
    const M = 8 // gap to the anchor and to the window edge
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = b.offsetWidth
    const h = b.offsetHeight
    const fits = (sd: Side) =>
      sd === 'top' ? anchor.top - M - h >= M : sd === 'bottom' ? anchor.bottom + M + h <= vh - M : sd === 'left' ? anchor.left - M - w >= M : anchor.right + M + w <= vw - M
    const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
    const order: Side[] = [side, opposite[side], ...(['top', 'bottom', 'right', 'left'] as Side[])]
    const sd = order.find(fits) ?? side
    let x = sd === 'left' ? anchor.left - M - w : sd === 'right' ? anchor.right + M : anchor.left + anchor.width / 2 - w / 2
    let y = sd === 'top' ? anchor.top - M - h : sd === 'bottom' ? anchor.bottom + M : anchor.top + anchor.height / 2 - h / 2
    x = Math.max(M, Math.min(vw - M - w, x))
    y = Math.max(M, Math.min(vh - M - h, y))
    b.style.left = `${x}px`
    b.style.top = `${y}px`
    b.style.visibility = 'visible'
  }, [anchor, side, label])
  // steady: keep the wrapper even with no tip, so what it holds is not rebuilt when the tip comes or goes
  if (!label && !steady) return <>{children}</>
  return (
    <span ref={ref} className={cx('inline-flex', className)} onPointerEnter={show} onPointerLeave={hide} onPointerDown={hide}>
      {children}
      {anchor &&
        createPortal(
          <span
            ref={bubble}
            role="tooltip"
            className="pointer-events-none fixed z-[100] max-w-64 rounded-lg bg-ink/95 px-2.5 py-1.5 text-[12px] leading-snug whitespace-pre-line text-surface shadow-lg"
            style={{ left: 0, top: 0, visibility: 'hidden', maxWidth: 'min(16rem, calc(100vw - 16px))' }}
          >
            {label}
          </span>,
          document.body,
        )}
    </span>
  )
}

/** small ⓘ that explains a setting on hover */
export function InfoTip({ text, side = 'top' }: { text: ReactNode; side?: Side }) {
  return (
    <Tip label={text} side={side}>
      <span className="inline-flex cursor-help text-muted hover:text-sub" aria-label={typeof text === 'string' ? text : undefined}>
        <Info size={14} strokeWidth={2} />
      </span>
    </Tip>
  )
}

// ---- buttons ------------------------------------------------------------------

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'default' | 'ghost' | 'danger' | 'soft'
  size?: 'sm' | 'md' | 'lg'
  active?: boolean
}

export function Button({ variant = 'default', size = 'md', active, className, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap transition-colors select-none disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' && 'h-8 rounded-lg px-2.5 text-[13px]',
        size === 'md' && 'h-9 rounded-[10px] px-3.5 text-[14px]',
        size === 'lg' && 'h-12 rounded-xl px-5 text-[15px] font-semibold',
        variant === 'primary' && 'bg-accent text-white hover:bg-accent-strong',
        variant === 'soft' && 'bg-accent-soft text-accent hover:bg-accent-soft-2',
        variant === 'default' && (active ? 'bg-accent-soft text-accent' : 'bg-panel text-ink hover:bg-panel-2'),
        variant === 'ghost' && (active ? 'bg-accent-soft text-accent' : 'text-sub hover:bg-panel'),
        variant === 'danger' && 'bg-danger-soft text-danger hover:bg-danger-soft-2',
        className,
      )}
    />
  )
}

/** square icon button with a tooltip */
export function IconButton({
  label,
  side = 'bottom',
  active,
  className,
  size = 32,
  tone,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; side?: Side; active?: boolean; size?: number; tone?: 'danger' }) {
  return (
    <Tip label={label} side={side}>
      <button
        type="button"
        aria-label={label}
        {...rest}
        style={{ width: size, height: size }}
        className={cx(
          'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-35',
          active ? 'bg-accent-soft text-accent' : tone === 'danger' ? 'text-sub hover:bg-danger-soft hover:text-danger' : 'text-sub hover:bg-panel hover:text-ink',
          className,
        )}
      />
    </Tip>
  )
}

// ---- form controls -------------------------------------------------------------------

export function Field({ label, children, hint, info, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; info?: ReactNode; className?: string }) {
  return (
    <label className={cx('block min-w-0', className)}>
      <span className="mb-1.5 flex items-center gap-1 text-[12px] font-medium text-sub">
        {label}
        {info && <InfoTip text={info} />}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[12px] leading-snug text-muted">{hint}</span>}
    </label>
  )
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('flex items-end gap-2', className)}>{children}</div>
}

const inputCls =
  'h-9 w-full min-w-0 rounded-[10px] border border-transparent bg-panel px-2.5 text-[14px] outline-none transition-colors hover:bg-panel-2 focus:border-accent focus:bg-surface disabled:opacity-50'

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
  prefix,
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
  /** short label inside the box, e.g. "X" */
  prefix?: string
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
    <div className={cx('relative min-w-0', className)}>
      {prefix && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[12px] font-medium text-muted">{prefix}</span>}
      <input
        className={cx(inputCls, unit && 'pr-9', prefix && 'pl-7', 'tabular-nums')}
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
      {unit && <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[12px] text-muted">{unit}</span>}
    </div>
  )
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, 'h-auto py-2 leading-snug', props.className)} />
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
    <div className={cx('relative min-w-0', className)}>
      <select
        className={cx(inputCls, 'cursor-pointer appearance-none pr-8')}
        style={{ WebkitAppearance: 'none', MozAppearance: 'none' }}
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
      <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted" />
    </div>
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
  const reset = () => onChange(min < 0 ? 0 : min)
  return (
    <div>
      <div className="mb-1 flex justify-between text-[12px] font-medium text-sub">
        <span>{label}</span>
        <Tip label={s.common.resetToZero}>
          <button type="button" className="tabular-nums text-muted hover:text-ink" onDoubleClick={reset}>
            {format ? format(value) : value}
          </button>
        </Tip>
      </div>
      <input
        type="range"
        className="h-5 w-full cursor-pointer"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onDoubleClick={reset}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  )
}

/** iOS-style on/off switch with a label on the left */
export function Switch({ checked, onChange, label, info }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; info?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-0.5">
      <span className="flex min-w-0 items-center gap-1 text-[13px]">
        {label}
        {info && <InfoTip text={info} />}
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-10 rounded-full bg-line-strong transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40" />
        <span className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-paper shadow-sm transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  )
}

export function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 py-0.5 text-[13px]">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-[12px] leading-snug text-muted">{hint}</span>}
      </span>
    </label>
  )
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  className,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; title?: string }[]
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cx('inline-flex rounded-[10px] bg-panel p-0.5', className)}>
      {options.map((o) => {
        const btn = (
          <button
            type="button"
            key={String(o.value)}
            aria-label={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex w-full flex-1 items-center justify-center gap-1 rounded-lg px-2.5 whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-7 text-[12px]' : 'h-8 text-[13px]',
              o.value === value ? 'bg-surface font-semibold text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-sub hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
        return o.title ? (
          <Tip key={String(o.value)} label={o.title} className="flex-1">
            {btn}
          </Tip>
        ) : (
          btn
        )
      })}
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
    <div className="relative min-w-0" ref={ref}>
      <div className="flex h-9 items-center gap-2 rounded-[10px] bg-panel pr-2 pl-1.5 hover:bg-panel-2">
        <button
          type="button"
          className={cx('h-6 w-6 shrink-0 rounded-md shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]', !value && 'checker')}
          style={value ? { background: value } : undefined}
          onClick={() => setOpen(!open)}
          aria-label={s.common.pickColor}
        />
        <input
          className="min-w-0 flex-1 bg-transparent text-[13px] uppercase tabular-nums outline-none"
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
        <div className="absolute z-30 mt-1.5 w-60 rounded-xl bg-surface p-3 shadow-[0_8px_28px_rgba(0,0,0,0.16)]">
          <div className="grid grid-cols-5 gap-2">
            {SWATCHES.map((c) => (
              <button
                type="button"
                key={c}
                className={cx('h-8 rounded-lg shadow-[inset_0_0_0_1px_rgba(0,0,0,0.1)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]', c === value && 'ring-2 ring-accent ring-offset-1')}
                style={{ background: c }}
                onClick={() => {
                  onStart?.()
                  onChange(c)
                }}
                aria-label={c}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="color"
              className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent p-0"
              value={value ?? '#ffffff'}
              onPointerDown={onStart}
              onChange={(e) => onChange(e.target.value)}
            />
            <span className="text-[12px] text-sub">{s.common.customColor}</span>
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

/** panel section with a title row */
export function Section({
  title,
  children,
  actions,
  className,
  info,
}: {
  title?: ReactNode
  children: ReactNode
  actions?: ReactNode
  className?: string
  info?: ReactNode
}) {
  return (
    <section className={cx('px-5 py-4', className)}>
      {(title || actions) && (
        <div className="mb-3 flex min-h-6 items-center justify-between gap-2">
          <h3 className="flex items-center gap-1 text-[14px] font-semibold text-ink">
            {title}
            {info && <InfoTip text={info} />}
          </h3>
          {actions}
        </div>
      )}
      <div className="space-y-3">{children}</div>
    </section>
  )
}

/** collapsible group, closed by default unless `open` */
export function Group({ title, children, open: initial = false, info }: { title: ReactNode; children: ReactNode; open?: boolean; info?: ReactNode }) {
  const [open, setOpen] = useState(initial)
  return (
    <section className="border-t border-line">
      <button type="button" className="flex h-12 w-full items-center gap-1 px-5 text-left text-[14px] font-semibold hover:bg-panel/60" onClick={() => setOpen(!open)}>
        <span className="flex flex-1 items-center gap-1">
          {title}
          {info && <InfoTip text={info} />}
        </span>
        <ChevronDown size={16} className={cx('text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="space-y-3 px-5 pb-5">{children}</div>}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-6 backdrop-blur-md" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('flex max-h-full w-full flex-col rounded-2xl bg-surface shadow-2xl', wide ? 'max-w-3xl' : 'max-w-md')}>
        <div className="flex items-center justify-between px-6 pt-5 pb-2">
          <h2 className="text-[18px] font-bold">{title}</h2>
          <IconButton label={s.common.close} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="overflow-auto px-6 py-3">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-6 pt-2 pb-5">{footer}</div>}
      </div>
    </div>
  )
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' }) {
  return (
    <div
      className={cx(
        'rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed',
        tone === 'info' && 'bg-panel text-sub',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'error' && 'bg-danger-soft text-danger',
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
  className,
}: {
  accept?: string
  multiple?: boolean
  onFiles: (f: File[]) => void
  children: ReactNode
  variant?: BtnProps['variant']
  size?: BtnProps['size']
  directory?: boolean
  className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => ref.current?.click()}>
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

/** opens a file dialog from code (for tiles and other custom triggers) */
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = multiple
    input.onchange = () => resolve([...(input.files ?? [])])
    input.click()
  })
}

export { cx }
