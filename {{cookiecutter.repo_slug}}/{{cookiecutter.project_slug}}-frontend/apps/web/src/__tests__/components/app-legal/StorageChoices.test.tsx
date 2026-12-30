import { StorageChoices } from '@/components/app-legal/StorageChoices'

import type { Analytics } from '@/lib/analytics'
import { analyticsChoice } from '@/lib/analyticsChoice'
import { mayKeep } from '@/lib/storageChoices'
import { storageItems } from '@/lib/storageDisclosure'

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/browserPush', () => ({ browserPushState: async () => 'off', removeBrowserPush: vi.fn() }))

const GOOGLE: Analytics = { tool: 'google', site: 'G-1', host: 'https://www.googletagmanager.com' }
const ITEMS = storageItems({ analytics: GOOGLE{% if cookiecutter.impersonation != "excluded" %}, impersonation: true{% endif %} })

afterEach(() => window.localStorage.clear())

const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Allow ${name}` })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const status = () => screen.getByRole('status').textContent
const shown = (name: string) => [box(name).checked, box(name).indeterminate]

async function opened(items = ITEMS) {
  render(<StorageChoices items={items} />)
  await act(async () => {})
}

describe('StorageChoices', () => {
  it('lists every item once, in the group it belongs to, each saying why it is fixed', async () => {
    await opened()

    expect(screen.getAllByRole('table')).toHaveLength(3)
    expect(
      screen
        .getAllByRole('rowheader')
        .map(({ textContent }) => textContent)
        .sort()
    ).toEqual(ITEMS.map(({ name }) => name).sort())
    const row = (name: string) => within(screen.getByRole('rowheader', { name }).closest('tr')!)
    expect(row('sessionid').getByText('Needed')).toBeTruthy()
    expect(row('push-sw.js').getByText('Not used')).toBeTruthy()
    expect([box('sessionid').disabled, box('push-sw.js').disabled, box('theme').disabled]).toEqual([true, true, false])
    expect([box('Needed').checked, box('Needed').disabled]).toEqual([true, true])
  })

  it('leaves out a group with nothing in it', async () => {
    await opened(ITEMS.filter(({ choice }) => choice !== 'analytics'))

    expect(screen.queryByText('Counting visits')).toBeNull()
  })

  it('ticks a group as one, a dash while only some of it is, and says it is not saved', async () => {
    await opened()
    expect([shown('Your preferences'), status()]).toEqual([[true, false], ''])

    await userEvent.click(box('theme'))
    expect([shown('Your preferences'), status(), mayKeep('theme')]).toEqual([[false, true], 'Not saved yet', true])
    await userEvent.click(box('Your preferences'))
    expect([shown('theme'), status()]).toEqual([[true, false], ''])
    await userEvent.click(box('Your preferences'))
    expect([shown('theme'), shown('time_zone')]).toEqual([
      [false, false],
      [false, false],
    ])

    await press('Save')
    expect([mayKeep('theme'), mayKeep('time_zone'), status()]).toEqual([false, false, 'Saved'])
    // Saved no more, once something is pressed again.
    await userEvent.click(box('theme'))
    await userEvent.click(box('theme'))
    expect(status()).toBe('')
  })

  it('allows and disallows all, and goes back to the defaults, none of it before it is saved', async () => {
    await opened()
    await press('Allow all')
    expect([shown('_ga'), shown('_ga_1'), analyticsChoice()]).toEqual([[true, false], [true, false], 'unasked'])
    await press('Save')
    expect([analyticsChoice(), status()]).toEqual(['accepted', 'Saved'])

    await press('Disallow all')
    expect([shown('_ga')[0], shown('theme')[0], shown('sessionid')[0], status()]).toEqual([
      false,
      false,
      true,
      'Not saved yet',
    ])
    await press('Save')
    expect([analyticsChoice(), mayKeep('theme')]).toEqual(['rejected', false])

    await press('Reset')
    expect([shown('_ga')[0], shown('theme')[0], status(), mayKeep('theme')]).toEqual([
      false,
      true,
      'Not saved yet',
      false,
    ])
    await press('Save')
    expect(mayKeep('theme')).toBe(true)
  })

  it('takes no press before the page answers', () => {
    const page = document.createElement('div')
    page.innerHTML = renderToString(<StorageChoices items={ITEMS} />)

    const all = [...page.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')]
    expect(all.length).toBeGreaterThan(4)
    expect(all.every(({ disabled }) => disabled)).toBe(true)
  })
})
