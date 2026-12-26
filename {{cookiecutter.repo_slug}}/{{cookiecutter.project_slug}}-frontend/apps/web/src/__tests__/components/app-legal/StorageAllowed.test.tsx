import { StorageAllowed } from '@/components/app-legal/StorageAllowed'

import { analyticsChoice, chooseAnalytics } from '@/lib/analyticsChoice'
import { mayKeep } from '@/lib/storageChoices'
import type { StorageItem } from '@/lib/storageDisclosure'

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.hoisted(() => ({ state: 'off' }))
const removeBrowserPush = vi.hoisted(() => vi.fn())
{%- if cookiecutter.offline != "excluded" %}
const offline = vi.hoisted(() => ({ copy: null as unknown, letGo: vi.fn(async (_options?: object) => true) }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline }))
{%- endif %}
vi.mock('@/lib/browserPush', () => ({ browserPushState: async () => push.state, removeBrowserPush }))

const item = (name: string, choice?: StorageItem['choice']): StorageItem => ({
  name,
  kind: 'localStorage',
  purpose: 'theme',
  setBy: 'site',
  lasts: 'cleared',
  choice,
})
const show = async (each: StorageItem) => {
  const { container } = render(<StorageAllowed item={each} />)
  // What the browser says of pushes comes a moment later.
  await act(async () => {})
  const box = screen.getByRole<HTMLInputElement>('checkbox', { name: `Allow ${each.name}` })
  return { box, says: () => [box.checked, box.disabled, container.textContent] }
}

describe('StorageAllowed', () => {
  beforeEach(() => {
    push.state = 'off'
    removeBrowserPush.mockReset()
  })
  afterEach(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true })
    window.localStorage.clear()
  })

  it('is ticked for good for what the site needs', async () => {
    const { says } = await show(item('sessionid'))

    expect(says()).toEqual([true, true, 'Needed'])
  })

  it('forgets what the site works without once unticked, and lets it be kept again', async () => {
    window.localStorage.setItem('theme', 'dark')
    const { box, says } = await show(item('theme', 'keep'))
    expect(says()).toEqual([true, false, ''])

    await userEvent.click(box)
    expect(says()).toEqual([false, false, ''])
    expect([mayKeep('theme'), window.localStorage.getItem('theme')]).toEqual([false, null])

    await userEvent.click(box)
    expect(says()).toEqual([true, false, ''])
    expect(mayKeep('theme')).toBe(true)
  })

  it("can't be pressed in the page as the server sends it, before anything would answer", () => {
    expect(renderToString(<StorageAllowed item={item('theme', 'keep')} />)).toContain('disabled=""')
    // Nobody is told notifications are on before the browser has said so.
    expect(renderToString(<StorageAllowed item={item('push-sw.js', 'push')} />)).not.toContain('checked')
  })

  it("is the banner's answer for Google's cookies, either way", async () => {
    const { box, says } = await show(item('_ga', 'analytics'))
    expect(says()).toEqual([false, false, ''])

    await userEvent.click(box)
    expect([box.checked, analyticsChoice()]).toEqual([true, 'accepted'])
    await userEvent.click(box)
    expect([box.checked, analyticsChoice()]).toEqual([false, 'rejected'])
  })

  it("can't be ticked for Google's cookies where the browser itself refuses", async () => {
    chooseAnalytics('accepted')
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true })
    const { says } = await show(item('_ga', 'analytics'))

    expect(says()).toEqual([false, true, 'Not used'])
  })

{%- if cookiecutter.offline != "excluded" %}
  it('goes for all that working offline stores, once what waits there may be lost', async () => {
    const { box, says } = await show(item('sync-<account>', 'offline'))
    expect(says()).toEqual([true, false, ''])
    offline.letGo.mockResolvedValueOnce(false)
    await userEvent.click(box)
    expect([box.checked, mayKeep('offline-copy')]).toEqual([true, true])

    await userEvent.click(box)
    expect([box.checked, mayKeep('offline-copy')]).toEqual([false, false])
    expect(offline.letGo).toHaveBeenCalledTimes(2)
    await userEvent.click(box)
    expect([box.checked, mayKeep('offline-copy')]).toEqual([true, true])
    expect(offline.letGo).toHaveBeenCalledTimes(2)
  })

{%- endif %}
  it('turns notifications off, which are turned on elsewhere', async () => {
    push.state = 'on'
    removeBrowserPush.mockImplementation(async () => {
      push.state = 'off'
    })
    const { box, says } = await show(item('push-sw.js', 'push'))
    expect(says()).toEqual([true, false, ''])

    await userEvent.click(box)
    await waitFor(() => expect(says()).toEqual([false, true, 'Not used']))
    expect(removeBrowserPush).toHaveBeenCalledOnce()
  })

  it.each(['off', 'blocked', 'unsupported'])('shows notifications as not used while they are %s', async (state) => {
    push.state = state
    const { says } = await show(item('push-sw.js', 'push'))

    expect(says()).toEqual([false, true, 'Not used'])
  })
})
