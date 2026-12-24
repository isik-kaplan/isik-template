import type { Analytics } from './analytics'
import { type View, viewOf } from './analyticsView'
import { countWithGoogle } from './googleAnalytics'

{% if cookiecutter.impersonation != "excluded" -%}
/** Whether support is signed in as somebody in this browser. Read at each view: another tab may have started it since
 *  this page was rendered. The cookie's name is lib/impersonation.ts's, which only the server can import. */
export function supportIsActing(): boolean {
  return document.cookie.split('; ').some((cookie) => cookie.startsWith('impersonating='))
}

{% endif -%}
// Their documented event endpoints, called here rather than through their scripts: a script decides for itself what it
// reads and sends, where this is all there is. Nothing is stored, and no cookie goes along.
function post(address: string, type: string, body: unknown) {
  fetch(address, {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    referrerPolicy: 'origin',
    headers: { 'Content-Type': type },
    body: JSON.stringify(body),
  }).catch(() => undefined)
}

const COUNT: Record<Analytics['tool'], (analytics: Analytics, view: View) => void> = {
  // text/plain, as Plausible's own script sends it: JSON would cost a preflight request each time.
  plausible: ({ site, host }, { origin, page, referrer }) =>
    post(`${host}/api/event`, 'text/plain', { name: 'pageview', domain: site, url: `${origin}${page}`, referrer }),
  umami: ({ site, host }, { origin, page, referrer }) =>
    post(`${host}/api/send`, 'application/json', {
      type: 'event',
      payload: { website: site, hostname: new URL(origin).hostname, url: page, referrer },
    }),
  google: countWithGoogle,
}

/** Counts one view of the page at `pathname`{% if cookiecutter.impersonation != "excluded" %}, unless support is there as somebody{% endif %}. */
export function countView(analytics: Analytics, pathname: string): void {
{%- if cookiecutter.impersonation != "excluded" %}
  if (supportIsActing()) return
{%- endif %}
  COUNT[analytics.tool](analytics, viewOf(pathname))
}
