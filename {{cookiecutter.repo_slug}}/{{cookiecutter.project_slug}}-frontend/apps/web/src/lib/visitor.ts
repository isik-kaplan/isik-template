import { serverConfig } from '@/config/server'

// nginx's $client_ip, overriding whatever the client sent.
const CLIENT_IP_HEADER = 'x-client-ip'

// Node's fetch would wait minutes on a backend that takes the connection and never answers, and the render with it.
export const BACKEND_TIMEOUT_MS = 10_000

// A caller that brings its own signal decides when it stops.
function timeBound(send: typeof fetch): typeof fetch {
  return (input, init) => send(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(BACKEND_TIMEOUT_MS) })
}

/** A fetch nginx rate-limits against this render's visitor, not the frontend; plain without a key. */
export function visitorFetch(
  requestHeaders: Headers,
  baseFetch: typeof fetch = (input, init) => fetch(input, init)
): typeof fetch {
  const key = serverConfig().FRONTEND_KEY
  const visitor = requestHeaders.get(CLIENT_IP_HEADER)
  if (!key || !visitor) return timeBound(baseFetch)
  return timeBound((input, init) => {
    const headers = new Headers(init?.headers)
    headers.set('X-Frontend-Key', key)
    headers.set('X-Visitor-Ip', visitor)
    return baseFetch(input, { ...init, headers })
  })
}
