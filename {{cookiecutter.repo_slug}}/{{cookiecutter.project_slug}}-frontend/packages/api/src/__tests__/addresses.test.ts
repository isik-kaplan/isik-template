import { API_WORDS, addressScrubber, scrubTransport } from '../addresses'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

const PAGES = ['/', '/auth/invitation/:token', '/auth/password-reset/:key', '/profile', '/admin/new']
const { text, value, envelope } = addressScrubber(PAGES)
const KEY = 'S3cret:4f_0c-KEY'

/** The fixed words of every path a schema names. */
const wordsOf = (schema: string) =>
  [...readFileSync(join(import.meta.dirname, schema), 'utf8').matchAll(/^\s+["'](\/v0\/[^"']*)["']/gm)]
    .flatMap(([, path]) => path.split('/'))
    .filter((word) => word && !word.includes('{'))

describe('API_WORDS', () => {
  it.each(['../schema.ts', '../../../auth-api/src/schema.ts'])('has every fixed word of the paths in %s', (schema) => {
    const words = wordsOf(schema)

    expect(words.length).toBeGreaterThan(10)
    expect(words.filter((word) => !API_WORDS.includes(word))).toEqual([])
  })
})

describe('text', () => {
  it.each([
    // The app's own pages, however they are written.
    [`/auth/invitation/${KEY}`, '/auth/invitation/:id'],
    ['/auth/invitation/[token]', '/auth/invitation/:id'],
    [`/auth/invitation/${KEY}?next=/x#${KEY}`, '/auth/invitation/:id'],
    [`https://example.test:8090/auth/password-reset/${KEY}/`, 'https://example.test:8090/auth/password-reset/:id/'],
    [`HTTPS://me:${KEY}@example.test/auth?k=${KEY}`, 'HTTPS://example.test/auth'],
    ['https://example.test', 'https://example.test'],
    [`test_project://auth/password-reset/${KEY}`, 'test_project://auth/password-reset/:id'],
    [`example.test/auth/invitation/${KEY}`, 'example.test/auth/invitation/:id'],
    [`auth/invitation/${KEY}`, 'auth/invitation/:id'],
    [`(auth/invitation/${KEY})`, '(auth/invitation/:id)'],
    [`to=auth/invitation/${KEY}`, 'to=/invitation/:id'],
    [`auth/invitation/${KEY}.js`, 'auth/invitation/:id'],
    [`/auth/invitation/${KEY}/${KEY}.js`, '/auth/invitation/:id/:id'],
    [`app://auth/invitation/${KEY}.js`, 'app://auth/invitation/:id'],
    [`://${KEY}.js`, '://:id'],
    // The API's.
    [
      `GET https://api.example.test/v0/invitation-tokens/${KEY}/claim/ 500`,
      'GET https://api.example.test/v0/invitation-tokens/:id/claim/ 500',
    ],
    [`/v0/device-authorizations/${KEY}/`, '/v0/device-authorizations/:id/'],
    // Anything else is hidden, never sent as it is.
    [`/${KEY}/${KEY}`, '/:id/:id'],
    [`https://elsewhere.example/${KEY}.js`, 'https://elsewhere.example/:id'],
    [`https://example.test/_next/${KEY}`, 'https://example.test/:id/:id'],
    // Among other words.
    [`Failed: "/auth/invitation/${KEY}", see (/profile).`, 'Failed: "/auth/invitation/:id", see (/profile).'],
    [`to=/auth/invitation/${KEY}, then`, 'to=/auth/invitation/:id, then'],
    [`key=${KEY}&to=/profile`, 'key=/profile'],
    [`key=${KEY}&to=https://example.test/profile`, 'key=https://example.test/profile'],
    [`url:https://example.test/profile`, 'url:https://example.test/profile'],
    [`/profile,https://example.test/${KEY}`, '/:id://:id/:id'],
    [`x://///${KEY}`, 'x://///:id'],
    [`://${KEY}`, '://:id'],
    ['next=%2Fauth%2Finvitation%2FKEY', ':id'],
    ['%22KEY', ':id'],
    ['%5BKEY', ':id'],
    [`sent ?key=${KEY}`, 'sent '],
    [`page?a=1&key=${KEY}`, 'page'],
    // No address at all.
    ['', ''],
    ['Is it on? Yes & no #418', 'Is it on? Yes & no #418'],
    ['100% sure', '100% sure'],
    ['this / that', 'this / that'],
    ['text/plain', 'text/plain'],
    ['Europe/Istanbul', 'Europe/Istanbul'],
    ['Mozilla/5.0 (X11) Chrome/140.0', 'Mozilla/5.0 (X11) Chrome/140.0'],
    ['npm:@sentry/nextjs', 'npm:@sentry/nextjs'],
    ['@/lib/x', '@/lib/x'],
    ['./x/y', './x/y'],
    ['(rsc)/./x', '(rsc)/./x'],
    ['a-/x', 'a-/x'],
    ['x]/y', 'x]/y'],
    // Code's own files, which a stack trace is read by.
    ['app:///_next/static/chunks/a1.js', 'app:///_next/static/chunks/a1.js'],
    ['https://example.test/_next/static/chunks/a1.js:1:20)', 'https://example.test/_next/static/chunks/a1.js:1:20)'],
    ['/app/apps/web/.next/server/chunks/a1.js', '/app/apps/web/.next/server/chunks/a1.js'],
    ['node_modules/next/dist/auth/x.js', 'node_modules/next/dist/auth/x.js'],
    ['/push-sw.js?v=1', '/push-sw.js'],
    ['app:///main.jsbundle', 'app:///main.jsbundle'],
  ])('says %s as %s', (said, expected) => {
    expect(text(said)).toBe(expected)
  })
})

describe('value', () => {
  it('reads every string however deep, and leaves what is no string', () => {
    const bytes = new Uint8Array([1])

    expect(value({ a: [`/auth/invitation/${KEY}`, 1, null, true, undefined], b: { c: '/profile' }, bytes })).toEqual({
      a: ['/auth/invitation/:id', 1, null, true, undefined],
      b: { c: '/profile' },
      bytes,
    })
    expect((value({ bytes }) as { bytes: unknown }).bytes).toBe(bytes)
  })

  it.each([
    'query',
    'query_string',
    'http.query',
    'url.query',
    'url.fragment',
    'http.fragment',
    'url.search',
    'params',
    'route.params',
    'params.token',
    'route.params.token',
    'cookie',
    'cookies',
    'http.request.header.next_router_state_tree',
    'http.response.header.location',
  ])('leaves out %s, which carries what an address did', (key) => {
    expect(value({ [key]: KEY, kept: 'yes' })).toEqual({ kept: 'yes' })
  })

  it.each(['queryClient', 'db.query.text', 'myparams', 'params_count', 'http.request.header.user_agent'])(
    'keeps %s',
    (key) => {
      expect(value({ [key]: 'x' })).toEqual({ [key]: 'x' })
    }
  )

  it('keeps of the headers those that say nothing, and scrubs the referrer', () => {
    const headers = {
      'User-Agent': 'x',
      Referer: `https://example.test/auth/invitation/${KEY}?a=1`,
      'content-type': 'text/plain',
      'accept-language': 'en',
      host: 'example.test',
      Cookie: KEY,
      'next-router-state-tree': KEY,
      'x-page-path': KEY,
    }

    expect(value({ headers })).toEqual({
      headers: {
        'User-Agent': 'x',
        Referer: 'https://example.test/auth/invitation/:id',
        'content-type': 'text/plain',
        'accept-language': 'en',
        host: 'example.test',
      },
    })
    expect(value({ headers: null })).toEqual({ headers: null })
    expect(value({ headers: '/profile?a=1' })).toEqual({ headers: '/profile' })
  })

  it('reads what an object is sent as, and stops at one inside itself', () => {
    const looped: Record<string, unknown> = { again: '/profile' }
    looped.self = looped
    const twice = { at: '/profile' }

    expect(value({ toJSON: () => ({ at: `/auth/invitation/${KEY}` }) })).toEqual({ at: '/auth/invitation/:id' })
    expect(value({ toJSON: 'x' })).toEqual({ toJSON: 'x' })
    expect(value(looped)).toEqual({ again: '/profile', self: '[Circular]' })
    expect(value([twice, twice])).toEqual([twice, twice])
  })
})

describe('envelope', () => {
  it('scrubs its header and every item, and still knows where it goes', () => {
    const dsn = `https://${KEY}@o1.ingest.sentry.io/1`
    const at = { transaction: `/auth/invitation/${KEY}` }

    expect(
      envelope([
        { dsn, trace: at },
        [
          [{ type: 'event' }, at],
          [{ type: 'x' }, `/${KEY}`],
        ],
      ])
    ).toEqual([
      { dsn, trace: { transaction: '/auth/invitation/:id' } },
      [
        [{ type: 'event' }, { transaction: '/auth/invitation/:id' }],
        [{ type: 'x' }, '/:id'],
      ],
    ])
    expect(envelope([{}, []])).toEqual([{}, []])
    expect(Object.keys(envelope([{}, []] as const)[0])).toEqual([])
  })
})

describe('scrubTransport', () => {
  it('scrubs whatever the transport is given, as itself, and answers with its answer', () => {
    const sent = vi.fn()
    const transport = {
      name: 'theirs',
      send(given: unknown) {
        sent(this.name, given)
        return 'answer'
      },
    }

    scrubTransport(transport, <E>(given: E) => ['scrubbed', given] as E)

    expect(transport.send('given')).toBe('answer')
    expect(sent.mock.calls).toEqual([['theirs', ['scrubbed', 'given']]])
  })

  it('has nothing to do where nothing is sent', () => {
    expect(() => scrubTransport(undefined, (given) => given)).not.toThrow()
  })
})
