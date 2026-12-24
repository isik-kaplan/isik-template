import type { Analytics } from '@/lib/analytics'
import type { View } from '@/lib/analyticsView'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const GOOGLE: Analytics = { tool: 'google', site: 'G-AB12', host: 'https://www.googletagmanager.com' }
const view = (page: string): View => ({ origin: 'https://example.test', page, referrer: 'https://search.example/' })
const named = (page: string) => ({
  page_location: `https://example.test${page}`,
  page_referrer: 'https://search.example/',
  page_title: page,
})

const switchedOff = () => (window as unknown as Record<string, unknown>)['ga-disable-G-AB12']
const tags = () => [...document.head.querySelectorAll('script')]

/** Stands in for Google's script: what it is told, and whether its own off switch was on at that moment. */
function listen() {
  const told: { command: unknown[]; off: unknown }[] = []
  window.dataLayer = {
    push: (command: IArguments) => told.push({ command: [...command], off: switchedOff() }),
  } as unknown as unknown[]
  return told
}

/** The browser running the tag's script, and the tick after it. */
function loads() {
  tags()[0].onload?.(new Event('load'))
  vi.runAllTimers()
}

let google: typeof import('@/lib/googleAnalytics')

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') })
  vi.resetModules()
  google = await import('@/lib/googleAnalytics')
})

afterEach(() => {
  for (const tag of tags()) tag.remove()
  delete window.dataLayer
  delete (window as unknown as Record<string, unknown>)['ga-disable-G-AB12']
  vi.useRealTimers()
})

describe('countWithGoogle', () => {
  it("loads Google's script once, switched off, telling it nothing until it is there", () => {
    google.countWithGoogle({ ...GOOGLE, site: 'G-AB12' }, view('/'))
    google.countWithGoogle(GOOGLE, view('/device'))

    expect(tags()).toHaveLength(1)
    expect(tags()[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-AB12')
    expect(tags()[0].async).toBe(true)
    expect(tags()[0].referrerPolicy).toBe('origin')
    expect(window.dataLayer).toEqual([])
    expect(switchedOff()).toBe(true)
  })

  it('writes the site into the address as a value, not as more of the address', () => {
    google.countWithGoogle({ ...GOOGLE, site: 'G-1&x=2' }, view('/'))

    expect(tags()[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-1%26x%3D2')
  })

  it('sets it up without advertising, then sends each waiting view, switched on for that long only', () => {
    google.countWithGoogle(GOOGLE, view('/'))
    google.countWithGoogle(GOOGLE, view('/device'))
    const told = listen()
    loads()

    expect(told.map(({ command }) => command)).toEqual([
      [
        'consent',
        'default',
        {
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
          analytics_storage: 'granted',
        },
      ],
      ['js', new Date('2026-12-23T10:00:00Z')],
      [
        'config',
        'G-AB12',
        {
          send_page_view: false,
          cookie_domain: 'none',
          cookie_expires: 15_552_000,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          ...named('/'),
        },
      ],
      ['event', 'page_view', { send_to: 'G-AB12', ...named('/') }],
      ['event', 'page_view', { send_to: 'G-AB12', ...named('/device') }],
    ])
    expect(told.every(({ off }) => off === false)).toBe(true)
    expect(switchedOff()).toBe(true)

    told.length = 0
    google.countWithGoogle(GOOGLE, view('/whats-new'))
    expect(told).toEqual([
      { command: ['event', 'page_view', { send_to: 'G-AB12', ...named('/whats-new') }], off: false },
    ])
    expect(switchedOff()).toBe(true)
  })

  it('hands over an arguments object, which is what the script reads', () => {
    google.countWithGoogle(GOOGLE, view('/'))
    loads()

    expect(Object.prototype.toString.call(window.dataLayer?.[0])).toBe('[object Arguments]')
  })

  it('tells a script that arrives after a rejection nothing at all', () => {
    google.countWithGoogle(GOOGLE, view('/'))
    google.forgetGoogle()
    const told = listen()
    loads()

    expect(told).toEqual([])
    expect(switchedOff()).toBe(true)
  })

  it('tries again at the next view when the script is blocked, without the views before', () => {
    google.countWithGoogle(GOOGLE, view('/'))
    tags()[0].onerror?.(new Event('error'))
    expect(tags()).toHaveLength(0)

    google.countWithGoogle(GOOGLE, view('/device'))
    expect(tags()).toHaveLength(1)
    const told = listen()
    loads()
    expect(told.filter(({ command }) => command[0] === 'event').map(({ command }) => command[2])).toEqual([
      { send_to: 'G-AB12', ...named('/device') },
    ])
  })

  it('waits a tick after the script, which works its queue off only then', () => {
    google.countWithGoogle(GOOGLE, view('/'))
    const told = listen()
    tags()[0].onload?.(new Event('load'))
    google.countWithGoogle(GOOGLE, view('/device'))
    expect(told).toEqual([])

    vi.runAllTimers()
    expect(told.filter(({ command }) => command[0] === 'event')).toHaveLength(2)
    expect(tags()).toHaveLength(1)
  })

  it('leaves a data layer that is already there', () => {
    window.dataLayer = ['theirs']
    google.countWithGoogle(GOOGLE, view('/'))

    expect(window.dataLayer).toEqual(['theirs'])
  })
})

describe('forgetGoogle', () => {
  it("removes Google's cookies and no other", () => {
    for (const name of ['_ga', '_ga_AB12', '_gallery', 'x_ga_1', 'theme']) document.cookie = `${name}=1; path=/`

    google.forgetGoogle()

    expect(document.cookie.split('; ').sort()).toEqual(['_gallery=1', 'theme=1', 'x_ga_1=1'])
    for (const name of ['_gallery', 'x_ga_1', 'theme']) document.cookie = `${name}=; path=/; max-age=0`
  })

  it('removes them under a page further down too', () => {
    document.cookie = '_ga=1; path=/'
    window.history.replaceState(null, '', '/docs/legal/terms')

    google.forgetGoogle()

    window.history.replaceState(null, '', '/')
    expect(document.cookie).toBe('')
  })
})
