import type { Analytics } from './analytics'
import type { View } from './analyticsView'

declare global {
  interface Window {
    dataLayer?: unknown[]
  }
}

const COOKIE_LIFETIME_SECONDS = 180 * 24 * 60 * 60

let script: HTMLScriptElement | null = null
let ready = false
let configured = false
let waiting: View[] = []

function gtag(..._command: unknown[]) {
  // Google's script reads the arguments object itself, and ignores an array.
  window.dataLayer!.push(arguments)
}

// Google's own off switch, which its script reads before each cookie and each request.
function switchOff(site: string, off: boolean) {
  Object.assign(window, { [`ga-disable-${site}`]: off })
}

/** Sends what waits, with the switch on for that long only. Left on, Google's script also reports by itself (its
 *  "enhanced measurement"): each history change with the page's whole address, keys and query included. */
function flush(site: string) {
  if (!waiting.length) return
  switchOff(site, false)
  if (!configured) {
    configured = true
    gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted',
    })
    gtag('js', new Date())
    gtag('config', site, {
      send_page_view: false,
      // This host's alone, so neither the admin nor the API is ever sent them.
      cookie_domain: 'none',
      cookie_expires: COOKIE_LIFETIME_SECONDS,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...named(waiting[0]),
    })
  }
  for (const view of waiting) gtag('event', 'page_view', { send_to: site, ...named(view) })
  waiting = []
  switchOff(site, true)
}

// Each one Google's script would otherwise read off the page.
const named = ({ origin, page, referrer }: View) => ({
  page_location: `${origin}${page}`,
  page_referrer: referrer,
  page_title: page,
})

/** Counts a view with Google Analytics, loading its script on the first. Only ever called after consent. */
export function countWithGoogle({ site, host }: Analytics, view: View): void {
  waiting.push(view)
  if (ready) return flush(site)
  if (script) return
  switchOff(site, true)
  window.dataLayer ??= []
  const tag = document.createElement('script')
  tag.src = `${host}/gtag/js?id=${encodeURIComponent(site)}`
  tag.async = true
  tag.referrerPolicy = 'origin'
  // A tick later: until then the script only queues what it is told, and works it off once the switch is back.
  tag.onload = () =>
    setTimeout(() => {
      ready = true
      flush(site)
    })
  // Blocked, or offline: the next view tries again.
  tag.onerror = () => {
    tag.remove()
    script = null
    waiting = []
  }
  script = tag
  document.head.append(tag)
}

/** Forgets what waits and removes Google's cookies. A script already loaded stays switched off. */
export function forgetGoogle(): void {
  waiting = []
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0]
    if (name === '_ga' || name.startsWith('_ga_')) document.cookie = `${name}=; path=/; max-age=0`
  }
}
