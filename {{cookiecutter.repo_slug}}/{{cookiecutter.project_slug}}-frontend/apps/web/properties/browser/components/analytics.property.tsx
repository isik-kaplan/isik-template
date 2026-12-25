import { AnalyticsChoice } from '@/components/app-legal/AnalyticsChoice'
import { SiteAnalytics } from '@/components/app-legal/SiteAnalytics'
import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

import type { Analytics } from '@/lib/analytics'
import { CHOICE_LIFETIME_MS, analyticsChoice, chooseAnalytics } from '@/lib/analyticsChoice'
import { COUNTED_PAGES, OTHER_PAGE, countedPage, viewOf } from '@/lib/analyticsView'
import { type Disclosed, storageItems } from '@/lib/storageDisclosure'

import { freshDom } from '../../support/dom'
import { navigation, requestHeaders } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, vi } from 'vitest'

const configured = vi.hoisted(() => ({ TOOL: 'none', SITE: '', HOST: '' }))
vi.mock('@/config/public', async (actual) => {
  const real = await actual<typeof import('@/config/public')>()
  const CONFIG = new Proxy(real.CONFIG, {
    get: (target, key: string) => (key === 'ANALYTICS' ? configured : target[key as keyof typeof target]),
  })
  return { ...real, CONFIG }
})
vi.mock('@/lib/getSession', () => ({
  getSession: async () => null,
  getLanguage: async () => 'en',
  getSessionState: async () => ({ language: 'en', offeredLanguages: ['en'] }),
}))

const HOST = 'https://stats.example.test'
const COOKIELESS: Analytics[] = [
  { tool: 'plausible', site: 'example.test', host: HOST },
  { tool: 'umami', site: 'website-id', host: HOST },
]
const GOOGLE: Analytics = { tool: 'google', site: 'G-AB12', host: 'https://www.googletagmanager.com' }

const page = fc.constantFrom(...COUNTED_PAGES)
// Nothing a page's own name could contain, so finding it anywhere is a leak.
const secret = fc.stringMatching(/^[A-Za-z0-9_-]{8,40}$/).map((key) => `K3Y${key}`)
const filled = (pattern: string, key: string) => pattern.replace(/:\w+/g, key)

const signal = (name: 'doNotTrack' | 'globalPrivacyControl', value: unknown) =>
  Object.defineProperty(navigator, name, { value, configurable: true })

const dropCookies = () => {
  for (const cookie of document.cookie.split('; ')) document.cookie = `${cookie.split('=')[0]}=; path=/; max-age=0`
}

const send = vi.fn(async (_address: string, _init?: RequestInit) => new Response())

beforeEach(() => {
  vi.stubGlobal('fetch', send)
})

afterEach(() => {
  signal('doNotTrack', null)
  signal('globalPrivacyControl', undefined)
  Object.assign(configured, { TOOL: 'none', SITE: '', HOST: '' })
  window.localStorage.clear()
  dropCookies()
  for (const script of document.head.querySelectorAll('script')) script.remove()
  delete window.dataLayer
})

/** Loads the tag SiteAnalytics put in the page, as the browser would, and gives what Google's script was told. */
function googleLoads(): unknown[][] {
  vi.useFakeTimers()
  const tag = document.head.querySelector('script')
  tag?.onload?.(new Event('load'))
  vi.runAllTimers()
  vi.useRealTimers()
  return (window.dataLayer ?? []).map((command) => [...(command as IArguments)])
}

describe('what a view says', () => {
  test.prop([page, secret, fc.webQueryParameters()])(
    "is the page's own name, with nothing that fills it",
    (pattern, key, query) => {
      const path = filled(pattern, key)
      window.history.replaceState(null, '', `${path}?${query}&token=${key}#${key}`)
      vi.spyOn(document, 'referrer', 'get').mockReturnValue(`https://elsewhere.example/${key}?q=${key}`)
      const view = viewOf(path)
      expect(view.page).toBe(pattern)
      expect(JSON.stringify(view)).not.toContain(key)
      vi.restoreAllMocks()
      window.history.replaceState(null, '', '/')
    }
  )

  test.prop([page, secret])('is nothing for an address no page has', (pattern, key) => {
    expect(countedPage(`${filled(pattern, key)}/${key}/${key}/${key}`)).toBe(OTHER_PAGE)
    expect(countedPage(`/${key}`)).toBe(OTHER_PAGE)
  })

  test.prop([fc.webUrl({ withQueryParameters: true })], { examples: [['android-app://com.example/x']] })(
    'names who linked here by the origin alone',
    (url) => {
      vi.spyOn(document, 'referrer', 'get').mockReturnValue(url)
      expect(viewOf('/').referrer).toBe(url.startsWith('http') ? `${url.split(/[/?#]/).slice(0, 3).join('/')}/` : '')
      vi.restoreAllMocks()
    }
  )
})

describe('the choice', () => {
  const NOW = Date.parse('2026-12-23T10:00:00Z')

  test.prop(
    [fc.constantFrom('accepted' as const, 'rejected' as const), fc.integer({ min: 0, max: 2 * CHOICE_LIFETIME_MS })],
    {
      examples: [
        ['accepted', CHOICE_LIFETIME_MS - 1],
        ['accepted', CHOICE_LIFETIME_MS],
      ],
    }
  )('stands until it lapses', (choice, later) => {
    vi.useFakeTimers({ now: NOW })
    chooseAnalytics(choice)
    vi.setSystemTime(NOW + later)
    expect(analyticsChoice()).toBe(later < CHOICE_LIFETIME_MS ? choice : 'unasked')
    vi.useRealTimers()
  })

  test.prop([fc.oneof(fc.string(), fc.json())], { examples: [['{'], ['null'], ['{}']] })(
    'is asked again over anything it did not write',
    (kept) => {
      window.localStorage.setItem('analytics-choice', kept)
      expect(analyticsChoice()).toBe('unasked')
    }
  )

  test.prop([fc.constantFrom(['doNotTrack', '1'] as const, ['globalPrivacyControl', true] as const)])(
    "gives way to the browser's own",
    ([name, value]) => {
      freshDom()
      chooseAnalytics('accepted')
      signal(name, value)
      render(<AnalyticsChoice />)
      expect(analyticsChoice()).toBe('refused')
      expect(screen.queryAllByRole('button')).toEqual([])
      signal(name, undefined)
    }
  )

  test.prop([fc.array(fc.boolean(), { minLength: 1, maxLength: 5 })])('is the last one made', (accepts) => {
    freshDom()
    window.localStorage.clear()
    expect(renderToString(<AnalyticsChoice />)).toBe('')
    render(<AnalyticsChoice />)
    for (const accept of accepts) {
      fireEvent.click(screen.getByRole('button', { name: accept ? 'Accept' : 'Reject' }))
      expect(analyticsChoice()).toBe(accept ? 'accepted' : 'rejected')
      expect(screen.getByRole('button', { pressed: true }).textContent).toBe(accept ? 'Accept' : 'Reject')
    }
  })
})

describe('counting', () => {
  test.prop([fc.constantFrom(...COOKIELESS), fc.array(page, { minLength: 1, maxLength: 6 }), secret])(
    'sends a cookieless tool each page once, keeping its keys, and stores nothing',
    (analytics, visited, key) => {
      freshDom()
      send.mockClear()
      send.mockRejectedValueOnce(new Error('blocked'))
      navigation.pathname = filled(visited[0], key)
      const { rerender } = render(<SiteAnalytics analytics={analytics} />)
      for (const pattern of visited) {
        navigation.pathname = filled(pattern, key)
        rerender(<SiteAnalytics analytics={analytics} />)
        rerender(<SiteAnalytics analytics={Object.assign({}, analytics)} />)
      }
      const pages = visited.filter((pattern, at) => pattern !== visited[at - 1])
      expect(send).toHaveBeenCalledTimes(pages.length)
      expect(JSON.stringify(send.mock.calls)).not.toContain(key)
      expect(send.mock.calls.every(([address]) => address.startsWith(`${HOST}/api/`))).toBe(true)
      expect(document.cookie).toBe('')
      expect(window.localStorage).toHaveLength(0)
      navigation.pathname = '/'
    }
  )

  test("asks before Google's script is loaded, tells it no key, and clears its cookies on a no", () => {
    freshDom()
    navigation.pathname = '/auth/invitation/K3Ysecret'
    const { rerender } = render(<SiteAnalytics analytics={GOOGLE} />)
    expect(document.head.querySelector('script')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }))
    expect(screen.queryByRole('region')).toBeNull()
    // Blocked once: the next page tries again.
    document.head.querySelector('script')?.onerror?.(new Event('error'))
    expect(document.head.querySelector('script')).toBeNull()
    navigation.pathname = '/auth/password-reset/K3Ysecret'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    navigation.pathname = '/device'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    expect(googleLoads().filter(([command]) => command === 'event')).toHaveLength(2)
    navigation.pathname = '/auth/verify-email/K3Ysecret'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    expect(window.dataLayer).toHaveLength(6)
    expect(JSON.stringify(window.dataLayer)).not.toContain('K3Y')

    for (const name of ['_ga', '_ga_AB12', 'theme']) document.cookie = `${name}=1; path=/`
    act(() => chooseAnalytics('rejected'))
    expect(document.cookie).toBe('theme=1')
    navigation.pathname = '/'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    expect(googleLoads()).toHaveLength(6)
  })

  test('takes a no from the banner, and asks nothing on the storage page', () => {
    freshDom()
    navigation.pathname = '/docs/storage'
    const { rerender } = render(<SiteAnalytics analytics={GOOGLE} />)
    expect(screen.queryByRole('region')).toBeNull()
    navigation.pathname = '/'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(analyticsChoice()).toBe('rejected')
    expect(document.head.querySelector('script')).toBeNull()
  })
{%- if cookiecutter.impersonation != "excluded" %}

  test.prop([fc.constantFrom(...COOKIELESS, GOOGLE), page])(
    'counts nobody while support is there as somebody',
    (analytics, path) => {
      freshDom()
      send.mockClear()
      chooseAnalytics('accepted')
      document.cookie = 'impersonating=1; path=/'
      navigation.pathname = path
      render(<SiteAnalytics analytics={analytics} />)
      expect(send).not.toHaveBeenCalled()
      expect(document.head.querySelector('script')).toBeNull()
      navigation.pathname = '/'
    }
  )
{%- endif %}
})

describe('what is on', () => {
  const tool = fc.constantFrom('none', 'plausible', 'umami', 'google')

  test.prop([tool, fc.boolean(), fc.constantFrom('', `${HOST}/`), fc.boolean(), fc.boolean()], {
    examples: [
      ['google', true, HOST, false, true],
      ['google', true, '', true, false],
      ['plausible', true, `${HOST}/`, false, false],
      ['umami', true, '', false, false],
      ['umami', false, '', false, false],
    ],
  })('is what the storage page discloses, and never on the admin', async (TOOL, sited, set, admin, sentry) => {
    freshDom()
    Object.assign(configured, { TOOL, SITE: sited ? 'G-AB12' : '', HOST: set })
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', sentry ? 'https://key@sentry.example/1' : '')
    requestHeaders.value = new Headers({ host: `${admin ? 'admin.' : ''}test-project.test` })
    const { default: StoragePage } = await import('@/app/docs/storage/page')
    render(await StoragePage())
    const on = TOOL !== 'none' && sited && !admin
    const named = { plausible: 'Plausible', umami: 'Umami', google: 'Google Analytics' }[TOOL]
    expect(screen.queryAllByRole('term').map((term) => term.textContent)).toEqual([
      ...(sentry ? ['Sentry'] : []),
      ...(on ? [named] : []),
    ])
    const listed = screen.getAllByRole('rowheader').map((header) => header.textContent)
    expect(listed.includes('_ga_AB12')).toBe(on && TOOL === 'google')
    vi.unstubAllEnvs()
  })

  test.prop([tool, fc.boolean()], {
    examples: [
      ['google', false],
      ['google', true],
      ['none', false],
    ],
  })('is what the layout counts with, and what its footer says', async (TOOL, admin) => {
    freshDom()
    Object.assign(configured, { TOOL, SITE: 'G-AB12' })
    requestHeaders.value = new Headers({ host: `${admin ? 'admin.' : ''}test-project.test` })
    const { default: RootLayout } = await import('@/app/layout')
    render(<>{(await resolveServerTree(await RootLayout({ children: <p>page</p> }))) as React.ReactNode}</>)
    const asks = TOOL === 'google' && !admin
    expect(screen.queryByRole('region', { name: 'Analytics cookies' }) !== null).toBe(asks)
    expect(screen.queryByRole('contentinfo')?.textContent?.includes('only if you agree') ?? false).toBe(asks)
    cleanup()
  })
})

describe('the storage disclosure', () => {
  const analytics = fc.constantFrom(null, ...COOKIELESS, GOOGLE)

  test.prop([fc.record({ analytics, sentry: fc.boolean(){% if cookiecutter.impersonation != "excluded" %}, impersonation: fc.boolean(){% endif %} })])(
    'lists every item that is on, with nothing left blank',
    (disclosed: Disclosed) => {
      freshDom()
      render(<StorageDisclosure disclosed={disclosed} />)
      const rows = screen.getAllByRole('row').slice(1)
      expect(rows.map((row) => row.querySelector('th')?.textContent)).toEqual(
        storageItems(disclosed).map(({ name }) => name)
      )
      for (const row of rows) {
        const [allowed, ...cells] = [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '')
        expect(['', 'Needed', 'Not used']).toContain(allowed)
        expect(cells).toHaveLength(2)
        expect(cells.every((cell) => cell.length > 0)).toBe(true)
      }
      expect(screen.queryByText(/None of it is used for analytics/) === null).toBe(
        disclosed.analytics?.tool === 'google'
      )
    }
  )
})

// Last: the choice kept for a browser that stores nothing stays in the module for the rest of this file.
describe('a browser that stores nothing', () => {
  test('keeps the choice until the page is left', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    chooseAnalytics('rejected')
    expect(analyticsChoice()).toBe('rejected')
    vi.restoreAllMocks()
  })
})
