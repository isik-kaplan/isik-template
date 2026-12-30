import { StrictMode } from 'react'

import { SiteAnalytics } from '@/components/app-legal/SiteAnalytics'

import type { Analytics } from '@/lib/analytics'
import { chooseAnalytics } from '@/lib/analyticsChoice'

import { act, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const pathname = vi.hoisted(() => ({ current: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))
const countView = vi.hoisted(() => vi.fn())
vi.mock('@/lib/countView', () => ({ countView }))

const PLAUSIBLE: Analytics = { tool: 'plausible', site: 'example.test', host: 'https://plausible.io' }
const GOOGLE: Analytics = { tool: 'google', site: 'G-1', host: 'https://www.googletagmanager.com' }

afterEach(() => {
  pathname.current = '/'
  countView.mockClear()
  Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true })
  window.localStorage.clear()
  document.cookie = '_ga=; path=/; max-age=0'
})

const counted = () => countView.mock.calls.map(([, path]) => path)

describe('SiteAnalytics', () => {
  it('counts nobody with Google who has not said yes', () => {
    render(<SiteAnalytics analytics={GOOGLE} />)

    expect(countView).not.toHaveBeenCalled()
  })

  it('takes Do Not Track for a no', () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true })
    document.cookie = '_ga=1; path=/'
    render(<SiteAnalytics analytics={GOOGLE} />)

    expect(countView).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
  })

  it('counts nothing with nothing on, and clears what Google left', () => {
    document.cookie = '_ga=1; path=/'
    const { container } = render(<SiteAnalytics analytics={null} />)

    expect(container.innerHTML).toBe('')
    expect(countView).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
  })

  it.each([PLAUSIBLE, { ...PLAUSIBLE, tool: 'umami' as const }])('counts with $tool without asking', (analytics) => {
    document.cookie = '_ga=1; path=/'
    const { container } = render(<SiteAnalytics analytics={analytics} />)

    expect(container.innerHTML).toBe('')
    expect(countView.mock.calls).toEqual([[analytics, '/']])
    expect(document.cookie).toBe('')
  })
})

describe('SiteAnalytics counting', () => {
  it('counts each page once, whatever renders again', () => {
    const { rerender } = render(<SiteAnalytics analytics={PLAUSIBLE} />, { wrapper: StrictMode })
    // The layout refreshed: the same page, in a new object.
    rerender(<SiteAnalytics analytics={Object.assign({}, PLAUSIBLE)} />)
    expect(counted()).toEqual(['/'])

    pathname.current = '/device'
    rerender(<SiteAnalytics analytics={PLAUSIBLE} />)
    pathname.current = '/'
    rerender(<SiteAnalytics analytics={PLAUSIBLE} />)
    expect(counted()).toEqual(['/', '/device', '/'])
  })

  it('counts with Google from the moment it is accepted until it is rejected, and clears its cookies then', () => {
    const { rerender } = render(<SiteAnalytics analytics={GOOGLE} />)
    act(() => chooseAnalytics('accepted'))
    expect(countView.mock.calls).toEqual([[GOOGLE, '/']])

    document.cookie = '_ga=1; path=/'
    pathname.current = '/device'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    expect(counted()).toEqual(['/', '/device'])
    expect(document.cookie).toBe('_ga=1')

    act(() => chooseAnalytics('rejected'))
    expect(document.cookie).toBe('')
    pathname.current = '/'
    rerender(<SiteAnalytics analytics={GOOGLE} />)
    expect(counted()).toEqual(['/', '/device'])

    // Accepted again on the same page, which counts again.
    act(() => chooseAnalytics('accepted'))
    act(() => chooseAnalytics('rejected'))
    act(() => chooseAnalytics('accepted'))
    expect(counted()).toEqual(['/', '/device', '/', '/'])
  })

  it('leaves the cookies of whoever accepted while the page wakes up', async () => {
    chooseAnalytics('accepted')
    document.cookie = '_ga=1; path=/'
    const removed = vi.spyOn(document, 'cookie', 'set')
    const holder = document.createElement('div')
    holder.innerHTML = renderToString(<SiteAnalytics analytics={GOOGLE} />)
    document.body.append(holder)

    render(<SiteAnalytics analytics={GOOGLE} />, { container: holder, hydrate: true })

    expect(removed).not.toHaveBeenCalled()
    expect(counted()).toEqual(['/'])
    removed.mockRestore()
    holder.remove()
  })
})
