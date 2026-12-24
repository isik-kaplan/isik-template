import { LINKED_PATHS } from '@/app.config'
import { startSentry } from '@/lib/sentry'

import * as Sentry from '@sentry/react-native'
import fc from 'fast-check'

// The SDK itself, but for its native half: what it gathers is what is being checked.
jest.mock('@sentry/react-native', () => jest.requireActual('@sentry/react-native'))

const secret = fc.stringMatching(/^[A-Za-z0-9_:-]{8,40}$/).map((key) => `K3Y${key}`)
const opened = fc.constantFrom(
  ...LINKED_PATHS.flatMap((path) => [
    (key: string) => `https://example.test${path}/${key}?next=${key}#${key}`,
    (key: string) => `myapp://${path.slice(1)}/${key}`,
    (key: string) => `${path.slice(1)}/${key}`,
  ])
)
const asked = fc.constantFrom(
  (key: string) => `https://api.example.test/v0/invitation-tokens/${key}/claim/`,
  (key: string) => `https://auth.example.test/v0/app/auth/provider/apple/authorize?state=${key}`
)

const sent: string[] = []
const hook = jest.fn((breadcrumb: Sentry.Breadcrumb) => breadcrumb)

beforeAll(() => {
  const options = { dsn: 'https://public@errors.example.test/1', tracesSampleRate: 1, enableNative: false }
  // Without a hook of the project's, breadcrumbs are scrubbed all the same.
  startSentry(options)
  Sentry.addBreadcrumb({ message: '/auth/verify-email/K3Yfirst' })
  startSentry({
    ...options,
    beforeBreadcrumb: hook,
    transport: () => ({
      send: async (envelope: unknown) => {
        sent.push(JSON.stringify(envelope))
        return {}
      },
      flush: async () => true,
    }),
  })
})

afterAll(() => Sentry.close())

describe("the app's Sentry", () => {
  it('sends no key of an address, whatever was opened, asked for and said around it', async () => {
    await fc.assert(
      fc.asyncProperty(secret, opened, asked, fc.constantFrom('', '"', '(', 'at '), async (key, open, ask, before) => {
        sent.length = 0
        const [address, url] = [open(key), ask(key)]
        Sentry.addBreadcrumb({ category: 'xhr', data: { url, to: address } })
        Sentry.startSpan({ name: `GET ${url}`, attributes: { 'http.url': url } }, () => undefined)
        Sentry.captureException(new Error(`Failed ${before}${address} after ${before}${url}`), { extra: { address } })
        Sentry.captureFeedback({ message: `${before}${address}` })
        await Sentry.flush()

        expect(hook).toHaveBeenCalled()
        for (const type of ['event', 'transaction', 'feedback'])
          expect(sent.some((envelope) => envelope.includes(`"type":"${type}"`))).toBe(true)
        expect(sent.join()).not.toContain('K3Y')
      })
    )
  })
})
