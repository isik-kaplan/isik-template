import { createElement } from 'react'

import { analyticsChoice, chooseAnalytics, useAnalyticsChoice } from '@/lib/analyticsChoice'

import { act, renderHook } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-23T10:00:00.000Z')

const signal = (name: 'doNotTrack' | 'globalPrivacyControl', value: unknown) =>
  Object.defineProperty(navigator, name, { value, configurable: true })

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
})

afterEach(() => {
  signal('doNotTrack', null)
  signal('globalPrivacyControl', undefined)
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.localStorage.clear()
})

describe('analyticsChoice', () => {
  it('is unasked until somebody chooses', () => {
    expect(analyticsChoice()).toBe('unasked')
  })

  it('is unasked again once the site data is cleared', () => {
    chooseAnalytics('accepted')
    window.localStorage.clear()

    expect(analyticsChoice()).toBe('unasked')
  })

  it.each(['accepted', 'rejected'] as const)('keeps that somebody %s, with the version and the date', (choice) => {
    chooseAnalytics(choice)

    expect(analyticsChoice()).toBe(choice)
    expect(JSON.parse(window.localStorage.getItem('analytics-choice') ?? '')).toEqual({
      choice,
      version: 1,
      at: '2026-12-23T10:00:00.000Z',
    })
  })

  it('asks again after 180 days, and not a moment before', () => {
    chooseAnalytics('accepted')

    vi.setSystemTime(NOW.getTime() + 180 * DAY - 1)
    expect(analyticsChoice()).toBe('accepted')
    vi.setSystemTime(NOW.getTime() + 180 * DAY)
    expect(analyticsChoice()).toBe('unasked')
  })

  it.each([
    JSON.stringify({ choice: 'accepted', version: 0, at: NOW.toISOString() }),
    JSON.stringify({ choice: 'maybe', version: 1, at: NOW.toISOString() }),
    JSON.stringify({ choice: 'accepted', version: 1 }),
    'null',
    'not json',
  ])('asks again when what is kept is another version or nothing it wrote: %s', (kept) => {
    window.localStorage.setItem('analytics-choice', kept)

    expect(analyticsChoice()).toBe('unasked')
  })

  it.each([
    ['doNotTrack', '1', 'refused'],
    ['doNotTrack', '0', 'accepted'],
    ['doNotTrack', 'unspecified', 'accepted'],
    ['globalPrivacyControl', true, 'refused'],
    ['globalPrivacyControl', false, 'accepted'],
  ] as const)('takes %s: %s over what was chosen', (name, value, expected) => {
    chooseAnalytics('accepted')
    signal(name, value)

    expect(analyticsChoice()).toBe(expected)
  })

  it('holds the choice for the page when the browser stores nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    chooseAnalytics('rejected')
    expect(analyticsChoice()).toBe('rejected')

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    chooseAnalytics('accepted')
    expect(analyticsChoice()).toBe('accepted')
  })
})

describe('useAnalyticsChoice', () => {
  it('follows a choice made here and one made in another tab, until it is let go', () => {
    const removed = vi.spyOn(window, 'removeEventListener')
    chooseAnalytics('rejected')
    const { result, unmount } = renderHook(() => useAnalyticsChoice())
    expect(result.current).toBe('rejected')

    act(() => chooseAnalytics('accepted'))
    expect(result.current).toBe('accepted')

    window.localStorage.setItem(
      'analytics-choice',
      JSON.stringify({ choice: 'rejected', version: 1, at: NOW.toISOString() })
    )
    act(() => void window.dispatchEvent(new Event('storage')))
    expect(result.current).toBe('rejected')

    unmount()
    expect(removed.mock.calls.map(([name]) => name)).toEqual(expect.arrayContaining(['storage', 'analytics-choice']))
  })

  it('is unknown on the server, which cannot read it', () => {
    chooseAnalytics('accepted')
    const Said = () => createElement('p', null, useAnalyticsChoice())

    expect(renderToStaticMarkup(createElement(Said))).toBe('<p>unknown</p>')
  })
})
