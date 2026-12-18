import { vi } from 'vitest'

/** This page as the prove page sends it back: at `path`, carrying the act `name` asked for with `args`. */
export function returningFrom(name: string, args: unknown, path = window.location.pathname) {
  sessionStorage.setItem('pending-act', JSON.stringify({ token: 'proved', name, args, path, at: Date.now() }))
  window.history.replaceState(null, '', `${path}?resume=proved`)
}

/** Runs `test` on a page come back from proving with every request answered `body`, and puts the page and fetch back
 *  after; it's handed the request sent as `method` to `path` once there is one. */
export async function afterProving(
  test: (sent: (method: string, path: string) => Promise<Request>) => Promise<void>,
  body: unknown = {}
) {
  const original = globalThis.fetch
  const fetchMock = vi.fn(
    async (..._: Parameters<typeof fetch>) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"9"' } })
  )
  globalThis.fetch = fetchMock as never
  const sent = (method: string, path: string) =>
    vi.waitFor(() => {
      const found = fetchMock.mock.calls
        .map((call) => new Request(...(call as [RequestInfo, RequestInit?])))
        .find((request) => request.method === method && new URL(request.url).pathname === path)
      if (!found) throw new Error(`nothing sent as ${method} ${path}`)
      return found
    })
  try {
    await test(sent)
  } finally {
    globalThis.fetch = original
    sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  }
}
