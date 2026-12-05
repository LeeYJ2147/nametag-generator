// Questions and answers at the foot of the intro page (s.seo.faq, the same list the search data and /llms.txt use).
// They are on the page itself, not only in the hidden search text, because Google reads the page after the app has
// started, and AI answers (AI Overviews, Gemini) quote what a visitor can see. Closed answers stay in the page.
import { useRef, useState, type MouseEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { s } from '../i18n'
import { cx } from './ui'

export function HomeFaq() {
  return (
    <section className="reveal border-t border-line py-12">
      <h2 className="mb-6 text-[32px] leading-tight font-bold tracking-[-0.03em] max-sm:text-[26px]">{s.seo.faqTitle}</h2>
      <div className="divide-y divide-line border-y border-line">
        {s.seo.faq.map(([q, a]) => (
          <FaqItem key={q} q={q} a={a} />
        ))}
      </div>
    </section>
  )
}

const EASE = 'cubic-bezier(.2,.8,.2,1)'

/** one question; the answer slides open and closed instead of jumping (a plain <details>, so it still works without scripts) */
function FaqItem({ q, a }: { q: string; a: string }) {
  const item = useRef<HTMLDetailsElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const anim = useRef<Animation | null>(null)
  // shown state for the arrow: it turns as soon as the click lands, not when the motion ends
  const [open, setOpen] = useState(false)

  const toggle = (e: MouseEvent) => {
    const d = item.current
    const b = body.current
    if (!d || !b) return
    e.preventDefault()
    const from = b.getBoundingClientRect().height
    anim.current?.cancel()
    if (!open) {
      d.open = true
      setOpen(true)
      const to = b.scrollHeight
      anim.current = b.animate(
        [
          { height: `${from}px`, opacity: 0, transform: 'translateY(-4px)' },
          { height: `${to}px`, opacity: 1, transform: 'none' },
        ],
        { duration: 380, easing: EASE },
      )
    } else {
      setOpen(false)
      const a2 = b.animate(
        [
          { height: `${from}px`, opacity: 1 },
          { height: '0px', opacity: 0 },
        ],
        { duration: 300, easing: EASE },
      )
      anim.current = a2
      a2.onfinish = () => {
        d.open = false
      }
    }
  }

  return (
    <details ref={item} className="group">
      <summary onClick={toggle} className="flex cursor-pointer list-none items-center gap-4 py-4 text-[16px] font-semibold text-ink select-none [&::-webkit-details-marker]:hidden">
        <h3 className="flex-1">{q}</h3>
        <ChevronDown size={18} className={cx('shrink-0 text-muted transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]', open && 'rotate-180')} />
      </summary>
      <div ref={body} className="overflow-hidden">
        <p className="max-w-3xl pr-10 pb-5 text-[15px] leading-relaxed text-sub">{a}</p>
      </div>
    </details>
  )
}
