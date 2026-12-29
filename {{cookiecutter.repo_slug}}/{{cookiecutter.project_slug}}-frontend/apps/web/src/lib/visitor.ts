import { serverConfig } from '@/config/server'

import { requestOrigin } from './requestOrigin'
import { TIME_ZONE_COOKIE_NAME } from './timeZoneCookie'

// nginx's $client_ip, overriding whatever the client sent.
const CLIENT_IP_HEADER = 'x-client-ip'
const TIME_ZONE = new RegExp(`(?:^|; )${TIME_ZONE_COOKIE_NAME}=([^;]+)`)

// Node's fetch would wait minutes on a backend that takes the connection and never answers, and the render with it.
export const BACKEND_TIMEOUT_MS = 10_000

// A caller that brings its own signal decides when it stops.
function timeBound(send: typeof fetch): typeof fetch {
  return (input, init) => send(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(BACKEND_TIMEOUT_MS) })
}

/** A fetch nginx rate-limits against this render's visitor, not the frontend; plain without a key. It carries the
 *  visitor's scheme either way: fetchOrigin() may reach nginx over http for a page served over https. */
export function visitorFetch(
  requestHeaders: Headers,
  baseFetch: typeof fetch = (input, init) => fetch(input, init)
): typeof fetch {
  const key = serverConfig().FRONTEND_KEY
  const visitor = requestHeaders.get(CLIENT_IP_HEADER)
  const scheme = new URL(requestOrigin(requestHeaders)).protocol.replace(':', '')
  const timeZone = TIME_ZONE.exec(String(requestHeaders.get('cookie')))
  return timeBound((input, init) => {
    // A Request brings its own headers, the session cookie among them: init's replace them, so they start from it.
    const headers = new Headers(input instanceof Request ? input.headers : undefined)
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value))
    headers.set('X-Forwarded-Proto', scheme)
    // For the times in the mail they are sent; the backend takes it as the cookie has it.
    if (timeZone) headers.set('X-Time-Zone', timeZone[1])
    if (key && visitor) {
      headers.set('X-Frontend-Key', key)
      headers.set('X-Visitor-Ip', visitor)
    }
    return baseFetch(input, { ...init, headers })
  })
}
