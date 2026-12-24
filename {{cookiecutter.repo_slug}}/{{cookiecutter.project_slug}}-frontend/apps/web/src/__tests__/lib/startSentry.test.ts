import { startSentry } from '@/lib/startSentry'

import { MARK, addressesOf, keptEnvelopes, requestsOf } from '../support/sentryEnvelopes'
import * as Sentry from '@sentry/nextjs'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The browser's own build, whole: what it gathers by itself is what is being checked.
vi.mock('@sentry/nextjs', async () => (await import('../support/sentryEnvelopes')).sentryBuild('index.client.js'))

const KEY = `${MARK}4f_0c:1tX`
const DSN = 'https://public@o1.ingest.sentry.io/1'
const { sent, transport, items } = keptEnvelopes()
// What the SDK had before the last step, so a pass is not of an SDK that gathered nothing.
const gathered: string[] = []

beforeAll(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  )
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  startSentry({
    dsn: DSN,
    // Without one, no session is told of.
    release: 'web@1',
    tracesSampleRate: 1,
    transport,
    beforeSend: (event) => {
      gathered.push(JSON.stringify(event))
      // As a project's own hook might.
      return Object.assign(event, { extra: { from: `/auth/verify-email/${KEY}` } })
    },
    beforeSendTransaction: (event) => {
      gathered.push(JSON.stringify(event))
      return event
    },
  })
})

beforeEach(() => {
  sent.length = 0
  gathered.length = 0
})

async function visit(address: string) {
  Sentry.captureRouterTransitionStart(address, 'push')
  window.history.pushState(null, '', address)
  for (const request of requestsOf(KEY)) await fetch(request)
  console.error(`At ${address}`)
  Sentry.captureException(new Error(`No answer from ${address}, asked by "${window.location.href}"`), {
    contexts: { page: { address, params: { token: KEY } } },
  })
  Sentry.captureMessage(address)
  Sentry.captureFeedback({ message: `It broke at ${window.location.href}`, url: window.location.href })
  Sentry.getActiveSpan()?.end()
  await Sentry.flush(100)
}

describe("the browser's Sentry", () => {
  it.each(addressesOf(KEY).map((address) => [address.split('?')[0], address]))(
    'sends nothing an address carried, from %s',
    async (_path, address) => {
      await visit(address)

      expect(gathered.join()).toContain(MARK)
      expect(sent.length).toBeGreaterThan(0)
      expect(sent.join()).not.toContain(MARK)
    }
  )

  it('still says where and what, in every kind of report', async () => {
    await visit(`/auth/password-reset/${KEY}`)

    const origin = window.location.origin
    const [event] = items('event')
    expect(event.request).toMatchObject({ url: `${origin}/auth/password-reset/:id` })
    expect(event.exception).toMatchObject({
      values: [
        {
          value: `No answer from /auth/password-reset/:id, asked by "${origin}/auth/password-reset/:id"`,
        },
      ],
    })
    expect(event.extra).toEqual({ from: '/auth/verify-email/:id' })
    expect(event.contexts).toMatchObject({ page: { address: '/auth/password-reset/:id' } })
    const crumbs = JSON.stringify(event.breadcrumbs)
    expect(crumbs).toContain('"to":"/auth/password-reset/:id"')
    expect(crumbs).toContain('https://api.example.test/v0/invitation-tokens/:id/claim/')
    expect(JSON.stringify(items('transaction'))).toContain('/v0/device-authorizations/:id/approve/')
    expect(JSON.stringify(items('feedback'))).toContain(`It broke at ${origin}/auth/password-reset/:id`)
    expect(items('session').length).toBeGreaterThan(0)
  })

  it('has nothing to scrub where Sentry sends nothing', () => {
    vi.spyOn(Sentry.getClient()!, 'getTransport').mockReturnValue(undefined)

    expect(() => startSentry({})).not.toThrow()
  })
})

describe('Sentry.init', () => {
  const SRC = join(import.meta.dirname, '../..')
  const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
    (file) => /\.tsx?$/.test(file) && !file.startsWith('__tests__')
  )

  it('is called by startSentry alone, which every runtime starts with', () => {
    const having = (pattern: RegExp) =>
      sources.filter((file) => pattern.test(readFileSync(join(SRC, file), 'utf8'))).sort()

    expect(having(/\binit\b[\s\S]*from '@sentry|Sentry\.init\(/)).toEqual([
      relative(SRC, join(SRC, 'lib/startSentry.ts')),
    ])
    expect(having(/^startSentry\(/m)).toEqual([
      'instrumentation-client.ts',
      'sentry.edge.config.ts',
      'sentry.server.config.ts',
    ])
  })
})
