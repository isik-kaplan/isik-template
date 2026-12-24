import { MARK, addressesOf, keptEnvelopes, requestsOf } from '@/__tests__/support/sentryEnvelopes'
import { startSentry } from '@/lib/startSentry'

import { test } from '@fast-check/vitest'
import * as Sentry from '@sentry/nextjs'
import fc from 'fast-check'
import { beforeAll, describe, expect, vi } from 'vitest'

// The browser's own build, whole: what it gathers by itself is what is being checked.
vi.mock('@sentry/nextjs', async () =>
  (await import('@/__tests__/support/sentryEnvelopes')).sentryBuild('index.client.js')
)

const { sent, transport, items } = keptEnvelopes()
const secret = fc.stringMatching(/^[A-Za-z0-9_:-]{8,40}$/).map((key) => `${MARK}${key}`)
// Any page and any request, by its place in the list: the lists are made for the key drawn.
const place = fc.nat({ max: 1000 })
const at = <T>(list: readonly T[], index: number) => list[index % list.length]

beforeAll(() => {
  // Nothing is sent before it starts, whatever it is given.
  startSentry({})
  startSentry({ dsn: 'https://public@o1.ingest.sentry.io/1', release: 'web@1', tracesSampleRate: 1, transport })
})

describe("the browser's Sentry", () => {
  test.prop([secret, place, place, fc.constantFrom('', '"', '(', 'at ')])(
    'sends no key of an address, whatever the page, the request and the words around it',
    async (key, page, request, before) => {
      sent.length = 0
      const address = at(addressesOf(key), page)
      const url = at(requestsOf(key), request)
      window.history.pushState(null, '', address)
      Sentry.addBreadcrumb({ type: 'http', data: { url, to: address } })
      // Of its own, not of the page load the SDK is still timing.
      const attributes = { 'http.url': url, 'http.query': key }
      Sentry.startSpan({ name: `GET ${url}`, forceTransaction: true, attributes }, () => undefined)
      Sentry.captureException(new Error(`Failed ${before}${address} after ${before}${url}`), {
        extra: { url, address },
      })
      Sentry.captureFeedback({ message: `${before}${window.location.href}` })
      await Sentry.flush(100)

      for (const type of ['event', 'transaction', 'feedback']) expect(items(type).length).toBeGreaterThan(0)
      expect(sent.join()).not.toContain(MARK)
    }
  )
})
