import { LINKED_PATHS } from '@/app.config'
import { startSentry } from '@/lib/sentry'

import * as Sentry from '@sentry/react-native'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// The SDK itself, but for its native half: what it gathers is what is being checked.
jest.mock('@sentry/react-native', () => jest.requireActual('@sentry/react-native'))

const MARK = 'K3Y'
const KEY = `${MARK}4f_0c:1tX`
const API = 'https://api.example.test'
const SITE = 'https://example.test'

// The emailed links, as the phone opens them, and as expo-router knows them.
const ADDRESSES = LINKED_PATHS.flatMap((path) => [
  `${SITE}${path}/${KEY}?next=${KEY}#${KEY}`,
  `myapp://${path.slice(1)}/${KEY}`,
  `${path}/${KEY}`,
  `${path.slice(1)}/${KEY}`,
])
const REQUESTS = [
  `${API}/v0/invitation-tokens/${KEY}/`,
  `${API}/v0/invitation-tokens/${KEY}/claim/`,
  `${API}/v0/invitation-tokens/${KEY}/decline/`,
  `https://auth.example.test/v0/app/auth/provider/apple/authorize?state=${KEY}`,
]

const sent: string[] = []
const kept: Sentry.Breadcrumb[] = []
const items = (type: string) =>
  sent
    .flatMap((envelope) => (JSON.parse(envelope) as [unknown, [{ type: string }, Record<string, unknown>][]])[1])
    .filter(([header]) => header.type === type)
    .map(([, payload]) => payload)

const options = {
  dsn: 'https://public@errors.example.test/1',
  release: 'app@1',
  tracesSampleRate: 1,
  enableNative: false,
  transport: () => ({
    send: async (envelope: unknown) => {
      sent.push(JSON.stringify(envelope))
      return {}
    },
    flush: async () => true,
  }),
}

beforeAll(() => {
  startSentry(options)
  // Where the SDK copies each breadcrumb to the phone's own SDK from.
  const scope = Sentry.getIsolationScope()
  const add = scope.addBreadcrumb.bind(scope)
  scope.addBreadcrumb = (breadcrumb, max) => {
    kept.push(breadcrumb)
    return add(breadcrumb, max)
  }
})

afterAll(() => Sentry.close())

beforeEach(() => {
  sent.length = 0
  kept.length = 0
})

async function open(address: string) {
  Sentry.addBreadcrumb({ category: 'navigation', data: { from: '/profile', to: address, params: { key: KEY } } })
  Sentry.startSpan({ name: address, attributes: { 'route.name': address, 'route.params.key': KEY } }, () => {
    for (const url of REQUESTS) {
      Sentry.addBreadcrumb({ category: 'xhr', type: 'http', data: { url } })
      Sentry.startSpan({ name: `GET ${url}`, attributes: { 'http.url': url } }, () => undefined)
    }
  })
  Sentry.captureException(new Error(`Could not open ${address}`), { extra: { address } })
  Sentry.captureFeedback({ message: `It broke at ${address}` })
  await Sentry.flush()
}

describe("the app's Sentry", () => {
  it.each(ADDRESSES)('sends nothing an address carried, from %s', async (address) => {
    await open(address)

    for (const type of ['event', 'transaction', 'feedback']) expect(items(type).length).toBeGreaterThan(0)
    expect(sent.join()).not.toContain(MARK)
  })

  it.each(LINKED_PATHS)('still says it was %s', async (path) => {
    await open(`${SITE}${path}/${KEY}`)

    expect(items('event')[0].extra).toEqual({ address: `${SITE}${path}/:id` })
  })

  it('still says where and what, and hands the phone breadcrumbs already scrubbed', async () => {
    await open(`${SITE}/auth/password-reset/${KEY}`)

    const [event] = items('event')
    expect(event.exception).toMatchObject({ values: [{ value: `Could not open ${SITE}/auth/password-reset/:id` }] })
    expect(event.extra).toEqual({ address: `${SITE}/auth/password-reset/:id` })
    expect(JSON.stringify(items('transaction'))).toContain(`${API}/v0/invitation-tokens/:id/claim/`)
    expect(kept.flatMap(({ data }) => data ?? [])).toEqual([
      { from: '/profile', to: `${SITE}/auth/password-reset/:id` },
      { url: `${API}/v0/invitation-tokens/:id/` },
      { url: `${API}/v0/invitation-tokens/:id/claim/` },
      { url: `${API}/v0/invitation-tokens/:id/decline/` },
      { url: 'https://auth.example.test/v0/app/auth/provider/apple/authorize' },
    ])
  })

  it("runs a project's own breadcrumb hook, before the scrubbing", () => {
    const hook = jest.fn((breadcrumb: Sentry.Breadcrumb) =>
      breadcrumb.message === 'drop' ? null : Object.assign(breadcrumb, { message: `/auth/verify-email/${KEY}` })
    )
    startSentry({ ...options, beforeBreadcrumb: hook })

    Sentry.addBreadcrumb({ message: 'drop' }, { said: 'why' })
    Sentry.addBreadcrumb({ message: 'keep' })

    expect(hook).toHaveBeenCalledWith(expect.objectContaining({ message: 'drop' }), { said: 'why' })
    expect(kept.map(({ message }) => message)).toEqual(['/auth/verify-email/:id'])
  })
})

describe('Sentry.init', () => {
  it('is called in lib/sentry.ts alone', () => {
    const root = join(__dirname, '../..')
    const sources = ['app', 'components', 'lib', 'theme'].flatMap((folder) =>
      readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' }).map((file) => join(folder, file))
    )

    expect(
      sources.filter(
        (file) =>
          /\.tsx?$/.test(file) &&
          /\binit\b[\s\S]*from '@sentry|Sentry\.init\(/.test(readFileSync(join(root, file), 'utf8'))
      )
    ).toEqual([join('lib', 'sentry.ts')])
  })
})
