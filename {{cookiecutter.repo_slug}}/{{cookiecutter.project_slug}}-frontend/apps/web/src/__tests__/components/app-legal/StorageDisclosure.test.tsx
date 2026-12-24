import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

import type { Analytics } from '@/lib/analytics'
import { type Disclosed, storageItems } from '@/lib/storageDisclosure'

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const NOTHING: Disclosed = { analytics: null, sentry: false{% if cookiecutter.impersonation != "excluded" %}, impersonation: false{% endif %} }
const GOOGLE: Analytics = { tool: 'google', site: 'G-AB12', host: 'https://www.googletagmanager.com' }
const PLAUSIBLE: Analytics = { tool: 'plausible', site: 'example.test', host: 'https://plausible.io' }

const regions = () => screen.getAllByRole('region').map((region) => within(region).getByRole('heading').textContent)

describe('StorageDisclosure', () => {
  it('is one section, named by its heading, while nothing optional is on', () => {
    render(<StorageDisclosure disclosed={NOTHING} />)

    expect(screen.getByRole('region', { name: 'Cookies and Storage' })).toBeTruthy()
    expect(regions()).toEqual(['Cookies and Storage'])
    expect(screen.getByText(/None of it is used for analytics or advertising/)).toBeTruthy()
  })

  it('lists every disclosed item with all that is said of it, in a table with real headers', () => {
    render(<StorageDisclosure disclosed={NOTHING} />)

    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers).toEqual(['Name', 'Type', 'Purpose', 'Set by', 'Kept for'])
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(
      storageItems(NOTHING).map(({ name }) => name)
    )
    expect(
      within(rows[0])
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['Cookie', 'Keeps you signed in between pages.', 'This site', 'Two weeks, or until you sign out'])
    expect(screen.getByText('Local storage')).toBeTruthy()
  })

  it("drops the claim that nothing is analytics once Google's cookies may be, and offers the choice", () => {
    render(<StorageDisclosure disclosed={Object.assign({}, NOTHING, { analytics: GOOGLE })} />)

    expect(screen.queryByText(/None of it is used for analytics/)).toBeNull()
    expect(screen.getByText(/those count visits, and are set only if you accept them/)).toBeTruthy()
    expect(regions()).toEqual(['Cookies and Storage', 'Your choice about Google Analytics', 'Services this site uses'])
    expect(screen.getByRole('region', { name: 'Your choice about Google Analytics' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: '_ga_AB12' })).toBeTruthy()
  })

  it('says what a cookieless tool and Sentry are sent, with nothing to choose', () => {
    render(<StorageDisclosure disclosed={Object.assign({}, NOTHING, { analytics: PLAUSIBLE, sentry: true })} />)

    expect(regions()).toEqual(['Cookies and Storage', 'Services this site uses'])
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
    expect(screen.queryByRole('button')).toBeNull()
  })
})
