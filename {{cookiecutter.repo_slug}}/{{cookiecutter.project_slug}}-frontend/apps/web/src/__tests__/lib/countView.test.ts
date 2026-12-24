import type { Analytics } from '@/lib/analytics'
import { COUNTED_PAGES } from '@/lib/analyticsView'
import { countView } from '@/lib/countView'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const countWithGoogle = vi.hoisted(() => vi.fn())
vi.mock('@/lib/googleAnalytics', () => ({ countWithGoogle }))

const PLAUSIBLE: Analytics = { tool: 'plausible', site: 'example.test', host: 'https://stats.example.test' }
const UMAMI: Analytics = { tool: 'umami', site: 'a-website-id', host: 'https://stats.example.test' }
const GOOGLE: Analytics = { tool: 'google', site: 'G-1', host: 'https://www.googletagmanager.com' }
const SECRET = 'S3cret-4f0c'

const send = vi.fn(async (_address: string, _init: RequestInit) => new Response())

beforeEach(() => {
  vi.stubGlobal('fetch', send)
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://search.example/?q=me')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  send.mockClear()
  countWithGoogle.mockClear()
  window.history.replaceState(null, '', '/')
})

const HOW = { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'origin' }

describe('countView', () => {
  it('tells Plausible the page, the site and who linked here', () => {
    countView(PLAUSIBLE, '/whats-new')

    expect(send).toHaveBeenCalledTimes(1)
    const [address, { body, ...init }] = send.mock.calls[0]
    expect(address).toBe('https://stats.example.test/api/event')
    expect(init).toEqual({ ...HOW, headers: { 'Content-Type': 'text/plain' } })
    expect(JSON.parse(body as string)).toEqual({
      name: 'pageview',
      domain: 'example.test',
      url: `${window.location.origin}/whats-new`,
      referrer: 'https://search.example/',
    })
  })

  it('tells Umami the same', () => {
    countView(UMAMI, '/whats-new')

    expect(send).toHaveBeenCalledTimes(1)
    const [address, { body, ...init }] = send.mock.calls[0]
    expect(address).toBe('https://stats.example.test/api/send')
    expect(init).toEqual({ ...HOW, headers: { 'Content-Type': 'application/json' } })
    expect(JSON.parse(body as string)).toEqual({
      type: 'event',
      payload: {
        website: 'a-website-id',
        hostname: window.location.hostname,
        url: '/whats-new',
        referrer: 'https://search.example/',
      },
    })
  })

  it('hands a view to Google and sends nothing itself', () => {
    countView(GOOGLE, '/whats-new')

    expect(countWithGoogle.mock.calls).toEqual([
      [GOOGLE, { origin: window.location.origin, page: '/whats-new', referrer: 'https://search.example/' }],
    ])
    expect(send).not.toHaveBeenCalled()
  })

  it.each([PLAUSIBLE, UMAMI, GOOGLE].flatMap((tool) => COUNTED_PAGES.map((page) => [tool.tool, page, tool] as const)))(
    'never tells %s the variable part, query or fragment of %s',
    (_name, page, analytics) => {
      const path = page.replace(/:\w+/g, SECRET)
      window.history.replaceState(null, '', `${path}?token=${SECRET}#${SECRET}`)
      vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${window.location.origin}/auth/password-reset/${SECRET}`)

      countView(analytics, path)

      const told = JSON.stringify([send.mock.calls, countWithGoogle.mock.calls])
      expect(told).not.toContain(SECRET)
      expect(told).toContain(page)
    }
  )

  it('lets a blocked request pass without a word', async () => {
    send.mockRejectedValueOnce(new Error('blocked'))
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)

    countView(PLAUSIBLE, '/')
    await new Promise((resolve) => setTimeout(resolve, 0))

    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it.each([PLAUSIBLE, UMAMI, GOOGLE])('counts nothing while support is signed in as somebody: $tool', (analytics) => {
    document.cookie = 'theme=1; path=/'
    document.cookie = 'impersonating=1; path=/'
    countView(analytics, '/')
    expect(send).not.toHaveBeenCalled()
    expect(countWithGoogle).not.toHaveBeenCalled()

    document.cookie = 'impersonating=; path=/; max-age=0'
    // Another cookie's value or longer name says nothing.
    document.cookie = 'theme=impersonating=1; path=/'
    document.cookie = 'impersonating_not=1; path=/'
    countView(analytics, '/')
    expect(send.mock.calls.length + countWithGoogle.mock.calls.length).toBe(1)
    document.cookie = 'theme=; path=/; max-age=0'
    document.cookie = 'impersonating_not=; path=/; max-age=0'
  })
{%- endif %}
})
