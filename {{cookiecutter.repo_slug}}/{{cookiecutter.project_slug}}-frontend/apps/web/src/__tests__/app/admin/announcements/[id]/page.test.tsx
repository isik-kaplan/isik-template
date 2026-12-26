import AnnouncementPage from '@/app/admin/announcements/[id]/page'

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
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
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
const oneOffNotice = vi.fn()
const oneOffReach = vi.fn()
const labels = async () => ({ data: { results: [{ slug: 'press', name: 'Press' }] } })
const groups = async () => ({ data: { results: [] } })
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, oneOffNotice, oneOffReach, labels, groups }) }))

const SENDER = { data: { is_superuser: false, permissions: ['notifications:send:one_off_notice'] } }
const STAFF = { data: { is_staff: true, is_superuser: false, permissions: [] } }
const DRAFT = {
  id: 'n1',
  title: 'Down on Sunday',
  body: 'From 8 to 9.',
  audience: { labels: ['press'] },
  channels: ['inbox', 'email'],
  forced: false,
  marketing: false,
  status: 'draft',
  sent_by_label: null,
  sending_from: null,
  reached: 0,
}
const SENT = {
  ...DRAFT,
  status: 'sent',
  sent_by_label: 'Ada',
  sending_from: '2026-03-04T12:00:00Z',
  reached: 41,
}
const answered = (data: unknown) => ({ data, response: new Response(null, { headers: { ETag: '"5"' } }) })
const page = (asked: Record<string, string> = {}) =>
  AnnouncementPage({ params: Promise.resolve({ id: 'n1' }), searchParams: Promise.resolve(asked) })
const facts = () => screen.getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling?.textContent])

describe('AnnouncementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(SENDER)
    oneOffNotice.mockResolvedValue(answered(DRAFT))
    oneOffReach.mockResolvedValue({ data: { people: 1, channels: ['inbox', 'email'] } })
  })

  it("puts a draft's people in the address first, everybody too", async () => {
    await expect(page()).rejects.toThrow('REDIRECT /announcements/n1?labels=press&filtered=1')
    oneOffNotice.mockResolvedValue(answered({ ...DRAFT, audience: undefined }))
    await expect(page()).rejects.toThrow('REDIRECT /announcements/n1?filtered=1')
    expect(oneOffNotice).toHaveBeenCalledWith('n1')
  })

  it('warns of nothing on a draft for people with one answer to a question', async () => {
    oneOffNotice.mockResolvedValue(answered({ ...DRAFT, audience: { is_staff: ['true'] } }))

    render(await page({ filtered: '1', is_staff: 'true' }))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('then finishes it for the people the address finds, against the version read', async () => {
    render(await page({ filtered: '1', is_staff: 'true' }))

    expect(oneOffReach).toHaveBeenCalledWith({ is_staff: ['true'] })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Down on Sunday')
    expect(screen.getByText('Draft')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to announcements' }).getAttribute('href')).toBe('/announcements')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Who gets it')
    expect(screen.getByRole('region', { name: 'Who gets it' }).textContent).toContain(
      'filters search,is_active,is_staff,labels'
    )
    expect(screen.getByRole('status').textContent).toBe('1 person right now.')
    // The people it was for are still offered, so nothing is lost by choosing others.
    expect(screen.queryByRole('alert')).toBeNull()
    expect(AnnouncementForm).toHaveBeenCalledWith({
      audience: { is_staff: ['true'] },
      people: 1,
      channels: ['inbox', 'email'],
      mayForce: false,
      draft: DRAFT,
      etag: '"5"',
    })
  })

  it('warns when what it was for is gone, since saving would then reach more people', async () => {
    oneOffNotice.mockResolvedValue(answered({ ...DRAFT, audience: { labels: ['gone'] } }))
    oneOffReach.mockResolvedValue({ data: undefined })

    render(await page({ filtered: '1' }))

    expect(screen.getByRole('alert').textContent).toMatch(/Choose who gets it again before you save\.$/)
    expect(screen.getByRole('status').textContent).toBe('Could not count who gets it. Load the page again.')
    expect(AnnouncementForm).toHaveBeenCalledWith(expect.objectContaining({ people: undefined, channels: [] }))
  })

  it('shows what was sent, to whom and by whom, and changes nothing', async () => {
    oneOffNotice.mockResolvedValue(answered(SENT))

    render(await page())

    expect(screen.getByText('From 8 to 9.')).toBeTruthy()
    expect(screen.getByText('Sent')).toBeTruthy()
    expect(facts()).toEqual([
      ['Who gets it', 'Labels: Press'],
      ['Where it goes', 'Inbox, Email'],
      ['Sent on', expect.stringMatching(/^Mar 4, 2026, /)],
      ['People', '41'],
      ['Sent by', 'Ada'],
    ])
    expect(AnnouncementForm).not.toHaveBeenCalled()
  })

  it.each([
    [{ forced: true }, 'Send it to them too'],
    [{ marketing: true }, "It's marketing: only people who asked for it"],
  ])('says of one marked %j whom it reached', async (marked, said) => {
    oneOffNotice.mockResolvedValue(
      answered({ ...SENT, ...marked, audience: { labels: ['press'], is_staff: ['true'] } })
    )

    render(await page())

    expect(facts()).toContainEqual(['People who turned these off', said])
    expect(facts()[0]).toEqual(['Who gets it', 'Staff: Staff; Labels: Press'])
  })

  it('shows staff who may not send a draft as it stands, for everybody when nothing narrows it', async () => {
    me.mockResolvedValue(STAFF)
    oneOffNotice.mockResolvedValue(answered({ ...DRAFT, audience: {} }))

    render(await page())

    expect(facts()).toEqual([
      ['Who gets it', 'Everyone'],
      ['Where it goes', 'Inbox, Email'],
    ])
  })

  it.each([
    ['nobody asking', { data: undefined }, answered(SENT)],
    ['no such announcement', SENDER, answered(undefined)],
    ['somebody who may not see them', { data: { is_staff: false, permissions: [] } }, answered(SENT)],
  ])('is not found for %s', async (_case, asking, read) => {
    me.mockResolvedValue(asking)
    oneOffNotice.mockResolvedValue(read)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
