import { CookieCard } from '@/components/app-legal/CookieCard'

import { COOKIE_CARD_PLACE, PLACES } from '@/config/cookieCard'
import type { Analytics } from '@/lib/analytics'
import { analyticsChoice, chooseAnalytics } from '@/lib/analyticsChoice'
import { openCookieCard } from '@/lib/cookieCard'
import { mayKeep } from '@/lib/storageChoices'
import { storageItems } from '@/lib/storageDisclosure'

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const pathname = vi.hoisted(() => ({ current: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))
vi.mock('@/lib/browserPush', () => ({ browserPushState: async () => 'off', removeBrowserPush: vi.fn() }))

const GOOGLE: Analytics = { tool: 'google', site: 'G-1', host: 'https://www.googletagmanager.com' }
const choosable = (analytics: Analytics | null) => {
  const items = storageItems({ analytics{% if cookiecutter.impersonation != "excluded" %}, impersonation: false{% endif %} })
  return items.filter(({ choice }) => choice)
}

afterEach(() => {
  pathname.current = '/'
  window.localStorage.clear()
  Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true })
})

const card = () => screen.queryByRole('region', { name: 'Cookies on this site' })
const group = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Allow ${name}` })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

async function asked() {
  const view = render(<CookieCard items={choosable(GOOGLE)} asks />)
  await act(async () => {})
  return view
}
async function openedByHand(items = choosable(null)) {
  const view = render(<CookieCard items={items} asks={false} />)
  await act(async () => openCookieCard())
  return view
}

describe('CookieCard asking', () => {
  it('comes by itself, refusing as easy as accepting, nobody counted unless they say so, and the page free', async () => {
    const { container } = await asked()

    expect(container.firstElementChild?.getAttribute('aria-live')).toBe('polite')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(document.body)
    expect(within(card()!).getByRole('heading').textContent).toBe('Cookies on this site')
    expect(card()!.tabIndex).toBe(-1)
    expect(within(card()!).getByRole('link').parentElement!.textContent).toBe(
      'Pick what this site may keep in your browser. You can change it at any time. Everything it stores is listed on Cookies and Storage'
    )
    expect(within(card()!).getByRole('link', { name: 'Cookies and Storage' }).getAttribute('href')).toBe(
      '/docs/storage'
    )
    expect([group('Needed').checked, group('Needed').disabled]).toEqual([true, true])
    expect([group('Your preferences').checked, group('Counting visits').checked]).toEqual([true, false])
    const [reject, accept] = ['Reject all', 'Accept all'].map((name) => screen.getByRole('button', { name }))
    expect(reject.className).toBe(accept.className)
    // Not answering is no answer, so there is nothing to close it with.
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    expect(analyticsChoice()).toBe('unasked')
  })

  it.each([
    ['/docs/storage', false],
    ['/profile/details', false],
    ['/docs/legal', true],
  ])('leaves it to the storage page, and stays out of the shell: %s', async (path, asks) => {
    pathname.current = path
    await asked()

    expect(card() !== null).toBe(asks)
  })

  it('says nothing on the server, which cannot know', () => {
    expect(renderToString(<CookieCard items={choosable(GOOGLE)} asks />)).toBe('<div aria-live="polite"></div>')
  })

  it.each([
    ['Reject all', 'rejected', false],
    ['Accept all', 'accepted', true],
    ['Save my choices', 'rejected', true],
  ])('takes %s for an answer, and goes', async (button, choice, kept) => {
    await asked()
    await press(button)

    expect(card()).toBeNull()
    expect([analyticsChoice(), mayKeep('theme')]).toEqual([choice, kept])
  })

  it('saves what was ticked, each group on its own', async () => {
    await asked()
    await userEvent.click(group('Counting visits'))
    await userEvent.click(group('Your preferences'))
    expect(analyticsChoice()).toBe('unasked')
    await press('Save my choices')

    expect([analyticsChoice(), mayKeep('theme'), mayKeep('time_zone')]).toEqual(['accepted', false, false])
  })

  it.each(['accepted', 'rejected'] as const)('asks nothing of whoever %s', async (choice) => {
    chooseAnalytics(choice)
    await asked()

    expect(card()).toBeNull()
  })

  it('asks nothing where the browser refuses for them', async () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true })
    await asked()

    expect(card()).toBeNull()
  })
})

describe('CookieCard asked for', () => {
  it('stays away until then where nothing needs an answer', async () => {
    render(<CookieCard items={choosable(null)} asks={false} />)
    expect(card()).toBeNull()

    await act(async () => openCookieCard())
    expect(document.activeElement).toBe(card())
    expect(screen.queryByRole('checkbox', { name: 'Allow Counting visits' })).toBeNull()
  })

  it.each([
    ['its cross', () => press('Close')],
    ['Escape', () => userEvent.keyboard('{Escape}')],
  ])('goes with %s, changing nothing', async (_, close) => {
    await openedByHand()
    await userEvent.click(group('Your preferences'))
    await userEvent.keyboard('a')
    expect(card()).toBeTruthy()
    await close()

    expect(card()).toBeNull()
    expect(mayKeep('theme')).toBe(true)
  })

  it('goes once saved', async () => {
    await openedByHand()
    await press('Save my choices')

    await waitFor(() => expect(card()).toBeNull())
  })

  it('stays away on the storage page, asked for or not', async () => {
    pathname.current = '/docs/storage'
    await openedByHand()

    expect(card()).toBeNull()
  })

  it('names what each group holds and what for, but for what is needed, which the page lists', async () => {
    await openedByHand(choosable(GOOGLE))

    const [needed, preferences, counting] = within(card()!).getAllByRole('group')
    expect(needed.textContent).toBe(
      'NeededAlways onKeeps you signed in, protects your account, and remembers what you chose here.'
    )
    expect(needed.querySelector('ul')).toBeNull()
    expect(preferences.textContent).toContain('themeRemembers the light or dark theme you picked.'.replace('R', ' R'))
    expect(preferences.textContent).not.toContain('Always on')
    expect(counting.textContent).toContain('_ga_1')
  })
})

describe('where it lies', () => {
  it('is one line to change, each place its own', async () => {
    await asked()

    expect(COOKIE_CARD_PLACE).toBe('bottom-right')
    expect(card()!.className).toContain(PLACES[COOKIE_CARD_PLACE])
    expect(new Set(Object.values(PLACES)).size).toBe(8)
  })
})
