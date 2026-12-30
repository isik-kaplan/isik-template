import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

import type { Analytics } from '@/lib/analytics'
import { type Disclosed, storageItems } from '@/lib/storageDisclosure'

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const NOTHING: Disclosed = { analytics: null, sentry: false{% if cookiecutter.impersonation != "excluded" %}, impersonation: false{% endif %} }
const GOOGLE: Analytics = { tool: 'google', site: 'G-AB12', host: 'https://www.googletagmanager.com' }
const PLAUSIBLE: Analytics = { tool: 'plausible', site: 'example.test', host: 'https://plausible.io' }

const headings = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

describe('StorageDisclosure', () => {
  it('is one section, named as the page is, while nothing optional is on', () => {
    render(<StorageDisclosure disclosed={NOTHING} />)

    expect(screen.getByRole('region', { name: 'Cookies and Storage' })).toBeTruthy()
    expect(headings()).toEqual([])
    expect(screen.getByText(/None of it is used for analytics or advertising/)).toBeTruthy()
  })

  it('lists every disclosed item with all that is said of it, in tables with real headers', () => {
    render(<StorageDisclosure disclosed={NOTHING} />)

    const [needed, preferences] = screen.getAllByRole('table').map((table) => within(table))
    for (const table of [needed, preferences]) {
      const headers = table.getAllByRole('columnheader').map((header) => header.textContent)
      expect(headers).toEqual(['Allowed', 'What for', 'Name', 'Kept for'])
    }
    expect(screen.getAllByRole('rowheader')).toHaveLength(storageItems(NOTHING).length)
    const [, first] = needed.getAllByRole('row')
    expect(within(first).getByRole('rowheader').textContent).toBe('sessionid')
    expect(
      within(first)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual([
      'Needed',
      'Keeps you signed in between pages.Cookie, set by this site',
      'Two weeks, or until you sign out',
    ])
    expect(screen.getAllByText('Local storage, set by this site')).toHaveLength(2)
  })

  it("drops the claim that nothing is analytics once Google's cookies may be, and offers the choice", () => {
    render(<StorageDisclosure disclosed={Object.assign({}, NOTHING, { analytics: GOOGLE })} />)

    expect(screen.queryByText(/None of it is used for analytics/)).toBeNull()
    expect(screen.getByText(/those count visits, and are set only if you accept them/)).toBeTruthy()
    expect(headings()).toEqual(['Services this site uses'])
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Allow Counting visits' }).checked).toBe(false)
    expect(screen.getByRole('rowheader', { name: '_ga_AB12' })).toBeTruthy()
  })

  it('says what a cookieless tool and Sentry are sent, with nothing to choose', () => {
    render(<StorageDisclosure disclosed={Object.assign({}, NOTHING, { analytics: PLAUSIBLE, sentry: true })} />)

    expect(headings()).toEqual(['Services this site uses'])
    expect(screen.getByText(/None of it is used for analytics or advertising/)).toBeTruthy()
    const services = screen.getByRole('region', { name: 'Services this site uses' })
    expect(
      within(services).getByText('Run by others or by this site itself, each is sent something when you visit.')
    ).toBeTruthy()
    expect(
      within(services)
        .getAllByRole('term')
        .map((term) => term.textContent)
    ).toEqual(['Sentry', 'Plausible'])
    expect(
      within(services)
        .getAllByRole('definition')
        .every((sent) => sent.textContent?.includes('It stores nothing in your browser'))
    ).toBe(true)
    expect(screen.queryByRole('checkbox', { name: 'Allow Counting visits' })).toBeNull()
  })
})
