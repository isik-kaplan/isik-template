import { StrictMode } from 'react'

import { SiteAnalytics } from '@/components/app-legal/SiteAnalytics'

import type { Analytics } from '@/lib/analytics'
import { chooseAnalytics } from '@/lib/analyticsChoice'

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
const banner = () => screen.queryByRole('region', { name: 'Analytics cookies' })

describe('SiteAnalytics asking', () => {
  it('asks before Google counts anybody, with both answers alike and the page free to use', async () => {
    const { container } = render(<SiteAnalytics analytics={GOOGLE} />)

    const asked = banner()!
    expect(asked.textContent).toBe(
      'May we use Google Analytics cookies to count visits? The site works the same either way. Cookies and Storage' +
        'RejectAccept'
    )
    expect(within(asked).getByRole('link').getAttribute('href')).toBe('/docs/storage')
    const [reject, accept] = within(asked).getAllByRole('button')
    expect(reject.className).toBe(accept.className)
    // Said when it appears, and never a dialog, a trap or a ticked box.
    expect(container.firstElementChild?.getAttribute('aria-live')).toBe('polite')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(document.activeElement).toBe(document.body)
    expect(countView).not.toHaveBeenCalled()

    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(reject)
    await userEvent.tab()
    expect(document.activeElement).toBe(accept)
  })

  it.each([
    ['/docs/storage', false],
    ['/profile/details', false],
    ['/docs/legal', true],
  ])('leaves the question to the storage page, and out of the shell: %s', (path, asks) => {
    pathname.current = path
    render(<SiteAnalytics analytics={GOOGLE} />)

    expect(banner() !== null).toBe(asks)
  })

  it('says nothing on the server, which cannot know', () => {
    expect(renderToString(<SiteAnalytics analytics={GOOGLE} />)).toBe('<div aria-live="polite"></div>')
  })

  it('takes Do Not Track for a no', () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true })
    document.cookie = '_ga=1; path=/'
    render(<SiteAnalytics analytics={GOOGLE} />)

    expect(banner()).toBeNull()
    expect(countView).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
  })

  it('neither asks nor counts with nothing on, and clears what Google left', () => {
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

  it('counts with Google from the moment it is accepted until it is rejected, and clears its cookies then', async () => {
    const { rerender } = render(<SiteAnalytics analytics={GOOGLE} />)
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }))
    expect(banner()).toBeNull()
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

  it('stops asking whoever rejects, and never counts them', async () => {
    render(<SiteAnalytics analytics={GOOGLE} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))

    expect(banner()).toBeNull()
    expect(countView).not.toHaveBeenCalled()
    expect(JSON.parse(window.localStorage.getItem('analytics-choice') ?? '').choice).toBe('rejected')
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
