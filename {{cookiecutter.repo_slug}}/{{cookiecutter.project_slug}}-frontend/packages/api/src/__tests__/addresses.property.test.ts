import { API_WORDS, addressScrubber, scrubTransport } from '../addresses'
import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect } from 'vitest'

const PAGES = ['/auth/invitation/:token', '/auth/password-reset/:key', '/profile']
const { text, value, envelope } = addressScrubber(PAGES)

// Nothing an address's own words could contain, so finding it anywhere is a leak.
const secret = fc.stringMatching(/^[A-Za-z0-9_:.~-]{8,40}$/).map((key) => `K3Y${key}`)
// A file under a path nobody listed is kept: it can't be told from a script's own.
const FILE = /\.(?:[cm]?[jt]sx?|map|css|bundle|jsbundle|hbc|node)[\d:]*$/i
const path = fc
  .tuple(
    fc.constantFrom('/auth/invitation/', '/auth/password-reset/', '/v0/invitation-tokens/', '/v0/users/', '/nowhere/'),
    secret,
    fc.constantFrom('', '/', '/claim/', '/more')
  )
  .filter(([before, key, after]) => before !== '/nowhere/' || after !== '' || !FILE.test(key))
  .map(([before, key, after]) => `${before}${key}${after}`)
const origin = fc.constantFrom('', 'https://example.test', 'http://api.example.test:8000', 'http://K3Y:K3Y@x.test')
const query = fc.oneof(
  fc.constant(''),
  secret.map((key) => `?next=${key}&x=/${key}`),
  secret.map((key) => `#${key}`)
)
const address = fc.tuple(origin, path, query).map((parts) => parts.join(''))
const around = fc.constantFrom('', ' ', '"', '(', "'", 'url=', 'GET ', '`')

describe('an address', () => {
  test.prop([address, around, around])('loses its keys wherever it is said, and keeps its own words', (at, a, b) => {
    const said = text(`${a}${at} ${b}${at}`)
    expect(said).not.toContain('K3Y')
    expect(text(said)).toBe(said)
  })

  test.prop([secret])('of the app by its scheme, by its host alone or by its route alone loses its key too', (key) => {
    expect(text(`myapp://auth/invitation/${key}`)).toBe('myapp://auth/invitation/:id'.concat(tail(key)))
    expect(text(`example.test/auth/invitation/${key}`)).not.toContain('K3Y')
    for (const before of ['', '(', '@', 'to=', '[']) {
      expect(text(`${before}auth/invitation/${key}`)).not.toContain('K3Y')
      expect(text(`${before}auth/invitation/${key}.js`)).not.toContain('K3Y')
    }
    expect(text(`next=%2Fauth%2Finvitation%2F${key}`)).toBe(':id')
    expect(text(`sent ?key=${key}`)).toBe('sent ')
    expect(text(`://${key}`)).not.toContain('K3Y')
  })

  test.prop([fc.array(fc.constantFrom(...API_WORDS), { minLength: 1, maxLength: 5 })])(
    'made of fixed words alone stays',
    (words) => {
      expect(text(`/v0/${words.join('/')}/`)).toBe(`/v0/${words.join('/')}/`)
    }
  )

  test.prop([fc.stringMatching(/^[a-z0-9]{1,12}$/)])('of a script stays, and what is no address is let be', (name) => {
    for (const kept of [`https://x.test/_next/${name}.js`, `app:///${name}.js`, `/srv/${name}.js:1:2`, `text/${name}`])
      expect(text(kept)).toBe(kept)
    expect(text(name)).toBe(name)
    expect(text(`${name} / ${name}`)).toBe(`${name} / ${name}`)
  })
})

/** The punctuation a key ends in, which is taken for the sentence's. */
const tail = (key: string) => /[),.;:}]*$/.exec(key)?.[0] ?? ''

describe('a report', () => {
  const { report } = fc.letrec((tie) => ({
    report: fc.oneof(
      { maxDepth: 4 },
      address,
      fc.constantFrom(null, 1, true, undefined, new Uint8Array([1])),
      fc.array(tie('report'), { maxLength: 3 }),
      fc.dictionary(fc.constantFrom('url', 'message', 'data', 'headers'), tie('report'), { maxKeys: 3 }),
      tie('report').map((inside) => ({ toJSON: () => inside }))
    ),
  }))

  test.prop([report, secret])('of any shape has no key left in it', (given, key) => {
    const carrying = {
      given,
      query_string: key,
      params: { key },
      'http.request.header.cookie': key,
      headers: { Cookie: key },
    }
    expect(JSON.stringify(value(carrying))).not.toContain('K3Y')
    const dsn = 'https://public@x.test/1'
    const sent: unknown[] = []
    const transport = { send: (one: unknown) => sent.push(one) }
    scrubTransport(transport, envelope)
    transport.send([{ dsn, given }, [[{ type: 'event' }, carrying]]])
    transport.send([{}, []])
    expect(JSON.stringify(sent)).not.toContain('K3Y')
    expect(JSON.stringify(sent)).toContain(dsn)
  })

  test('inside itself ends, and no transport is none to scrub', () => {
    const looped: Record<string, unknown> = {}
    looped.self = looped
    expect(value(looped)).toEqual({ self: '[Circular]' })
    expect(() => scrubTransport(undefined, envelope)).not.toThrow()
  })
})
