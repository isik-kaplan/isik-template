import { startSentry } from '@/lib/startSentry'

import { MARK, addressesOf, keptEnvelopes, requestsOf } from '../support/sentryEnvelopes'
import * as Sentry from '@sentry/nextjs'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Middleware's own build.
vi.mock('@sentry/nextjs', async () => (await import('../support/sentryEnvelopes')).sentryBuild('edge/index.js'))

const KEY = `${MARK}4f_0c:1tX`
const { sent, transport, items } = keptEnvelopes()
const gathered: string[] = []

beforeAll(() => {
  startSentry({
    dsn: 'https://public@o1.ingest.sentry.io/1',
    tracesSampleRate: 1,
    transport,
    beforeSend: (event) => {
      gathered.push(JSON.stringify(event))
      return event
    },
  })
})

beforeEach(() => {
  sent.length = 0
  gathered.length = 0
})

/** A page failing as Next tells of it, with a request to the API inside a span. */
async function render(address: string, route: string) {
  const headers = {
    host: 'example.test',
    referer: `https://example.test${address}`,
    cookie: `sessionid=${KEY}`,
    'x-page-path': address,
    'next-router-state-tree': encodeURIComponent(JSON.stringify(['auth', ['token', KEY, 'd']])),
  }
  await Sentry.startSpan({ name: `GET ${address}`, attributes: { 'http.target': address } }, async () => {
    for (const url of requestsOf(KEY)) {
      Sentry.startSpan({ name: `GET ${url}`, op: 'http.client', attributes: { 'http.url': url } }, () => undefined)
      Sentry.addBreadcrumb({ category: 'http', type: 'http', data: { url, 'http.query': KEY } })
    }
    Sentry.captureRequestError(
      new Error(`Rendering ${address} failed`),
      { path: address, method: 'GET', headers },
      { routerKind: 'App Router', routePath: route, routeType: 'render' }
    )
  })
  await Sentry.flush(100)
}

describe("the edge's Sentry", () => {
  it.each(addressesOf(KEY).map((address) => [address.split('?')[0], address]))(
    'sends nothing an address carried, from %s',
    async (path, address) => {
      await render(address, path.replaceAll(KEY, '[key]'))

      expect(gathered.join()).toContain(MARK)
      expect(items('event')).toHaveLength(1)
      expect(sent.join()).not.toContain(MARK)
    }
  )

  it('still says which page and which request', async () => {
    await render(`/auth/verify-email/${KEY}`, '/auth/verify-email/[key]')

    const [event] = items('event')
    expect(event.transaction).toBe('GET /auth/verify-email/:id')
    expect(event.exception).toMatchObject({ values: [{ value: 'Rendering /auth/verify-email/:id failed' }] })
    expect(event.contexts).toMatchObject({ nextjs: { request_path: '/auth/verify-email/:id' } })
    expect(event.request).toMatchObject({
      headers: { host: 'example.test', referer: 'https://example.test/auth/verify-email/:id' },
    })
    const transactions = JSON.stringify(items('transaction'))
    expect(transactions).toContain('"transaction":"GET /auth/verify-email/:id"')
    expect(transactions).toContain('GET https://api.example.test/v0/invitation-tokens/:id/claim/')
  })
})
