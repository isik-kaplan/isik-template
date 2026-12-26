import NewAnnouncementPage from '@/app/admin/announcements/new/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
{%- if cookiecutter.phone != "excluded" %}
vi.mock('@/config/phone', () => ({ phoneRequirement: () => 'none' }))
{%- endif %}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({ specs }: { specs: { name: string }[] }) => <p>filters {specs.map(({ name }) => name).join()}</p>,
}))
const AnnouncementForm = vi.fn((_props: unknown) => <p>the form</p>)
vi.mock('@/components/app-admin/AnnouncementForm', () => ({
  AnnouncementForm: (props: unknown) => AnnouncementForm(props),
}))
const me = vi.fn()
const oneOffReach = vi.fn()
const labels = async () => ({ data: { results: [{ slug: 'press', name: 'Press' }] } })
const groups = async () => ({ data: { results: [] } })
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, oneOffReach, labels, groups }) }))

const SENDER = { data: { is_superuser: false, permissions: ['notifications:send:one_off_notice'] } }
const page = (asked: Record<string, string> = {}) => NewAnnouncementPage({ searchParams: Promise.resolve(asked) })

describe('NewAnnouncementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(SENDER)
    oneOffReach.mockResolvedValue({ data: { people: 12, channels: ['inbox'] } })
  })

  it('writes to the people the address finds, saying how many they are', async () => {
    render(await page({ labels: 'press', is_staff: 'nonsense' }))

    expect(oneOffReach).toHaveBeenCalledWith({ labels: ['press'] })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('New announcement')
    expect(screen.getByRole('link', { name: 'Back to announcements' }).getAttribute('href')).toBe('/announcements')
    expect(screen.getByRole('region', { name: 'Who gets it' }).textContent).toContain(
      'filters search,is_active,is_staff,labels'
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Who gets it' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('12 people right now.')
    expect(AnnouncementForm).toHaveBeenCalledWith({
      audience: { labels: ['press'] },
      people: 12,
      channels: ['inbox'],
      mayForce: false,
    })
  })

  it('says so when they could not be counted, with nowhere to send it', async () => {
    me.mockResolvedValue({ data: { is_superuser: true, permissions: [] } })
    oneOffReach.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByRole('status').textContent).toBe('Could not count who gets it. Load the page again.')
    expect(AnnouncementForm).toHaveBeenCalledWith({ audience: {}, people: undefined, channels: [], mayForce: true })
  })

  it.each([{ data: undefined }, { data: { is_staff: true, is_superuser: false, permissions: [] } }])(
    'is not found for somebody who may not send',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(oneOffReach).not.toHaveBeenCalled()
    }
  )
})
