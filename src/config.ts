// Settings a maintainer may want to change without touching the screens.

/** where bug reports and requests go (shown on the intro page and in the how-to popup) */
export const CONTACT_EMAIL = 'june040929@gmail.com'

export function contactHref(subject: string) {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`
}
