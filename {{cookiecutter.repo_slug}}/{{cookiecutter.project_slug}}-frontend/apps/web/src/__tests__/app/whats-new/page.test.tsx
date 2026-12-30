import WhatsNewPage, { generateMetadata } from '@/app/whats-new/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const language = vi.hoisted(() => ({ current: 'en' }))
const changelog = vi.hoisted(() => vi.fn())
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => language.current }))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ releaseNotes: changelog }) }))

const RELEASES = [
  {
    version: '0.3.0',
    date: '2027-01-01',
    notes: ['A new screen.', 'A second thing.'],
  },
  { version: '0.2.0', date: '2026-12-21', notes: ['A lock.'] },
]

describe('WhatsNewPage', () => {
  beforeEach(() => {
    language.current = 'en'
    changelog.mockResolvedValue({ data: RELEASES })
  })

  it("lists every release newest first, each with its day and its notes, in the visitor's language", async () => {
    render(await WhatsNewPage())

    expect(screen.getByRole('heading', { level: 1, name: "What's new" })).toBeTruthy()
    expect(screen.getByText('What each release brings.')).toBeTruthy()
    expect(screen.getByRole('main').contains(screen.getByRole('link', { name: 'Back to home' }))).toBe(true)
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/')
    const releases = screen.getAllByRole('region')
    expect(releases.map((release) => release.getAttribute('aria-labelledby'))).toEqual([
      'release-0.3.0',
      'release-0.2.0',
    ])
    expect(screen.getByRole('region', { name: '0.3.0' })).toBe(releases[0])
    const newest = within(releases[0])
    expect(newest.getByText('Jan 1, 2027').getAttribute('datetime')).toBe('2027-01-01')
    expect(newest.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'A new screen.',
      'A second thing.',
    ])
    expect(within(releases[1]).getByRole('listitem').textContent).toBe('A lock.')
    // The line's square is filled at the newest alone.
    expect(releases.map((release) => release.querySelector('.bg-foreground') !== null)).toEqual([true, false])
    expect(changelog).toHaveBeenCalledWith('en')
    expect(screen.queryByText('Nothing to show yet.')).toBeNull()
  })

  it('reads a release day as written, whatever the time zone', async () => {
    language.current = 'de'

    render(await WhatsNewPage())

    expect(screen.getByText('21.12.2026')).toBeTruthy()
    expect(changelog).toHaveBeenCalledWith('de')
  })

  it.each([[[]], [undefined]])('says there is nothing yet when the server lists %s', async (data) => {
    changelog.mockResolvedValue({ data })

    render(await WhatsNewPage())

    expect(screen.getByText('Nothing to show yet.')).toBeTruthy()
    expect(screen.queryAllByRole('region')).toEqual([])
  })

  it('is titled for the browser tab', async () => {
    expect(await generateMetadata()).toEqual({ title: "What's new" })
  })
})
