import { looks } from '@/__tests__/support/looks'
import PeoplePage from '@/app/admin/people/page'

{% if cookiecutter.profile_photo != "excluded" %}import { ResolvingImage } from '../../../support/resolvingImage'
{% endif %}import { fireEvent, render, screen, {% if cookiecutter.profile_photo != "excluded" %}waitFor, {% endif %}within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
{%- if cookiecutter.people_export != "excluded" %}
vi.mock('@/lib/runFiles', () => ({ runFiles: async () => (id: string) => `http://files.test/${id}` }))
{%- endif %}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the sortable headers and the bulk actions, which are client components on the page.
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: ({
    specs,
  }: {
    specs: {
      name: string
      label?: string
      anyLabel?: string
      placeholder?: string
      options?: { value: string; label: string }[]
      fields?: string[]
      words?: Record<string, string>
    }[]
  }) => (
    <p>
      filters{' '}
      {specs
        // Offered only by a project with more than one.
        .filter((spec) => spec.name !== 'language')
        .map(
          (spec) =>
            `${spec.name}(${spec.label ?? ''}|${spec.anyLabel ?? ''}${spec.placeholder ? `|${spec.placeholder}` : ''})=${(spec.fields ?? (spec.options ?? []).map((option) => option.label)).join('/')}${spec.words ? `[${Object.values(spec.words).join('|')}]` : ''}`
        )
        .join(' ')}
    </p>
  ),
}))
const ResourcePaginator = vi.fn(async ({ totalPages }: { totalPages: number }) => <p>pages {totalPages}</p>)
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: (props: { totalPages: number }) => ResourcePaginator(props),
}))
{%- if cookiecutter.profile_photo != "excluded" %}
vi.mock('@/lib/photoUrl', () => ({
  photoUrls: async () => (photo?: string) => photo && `http://api.example.test${photo}`,
}))
{%- endif %}
const me = vi.fn()
const users = vi.fn()
const labels = vi.fn()
const groups = vi.fn()
const accountDeletion = vi.fn()
{%- if cookiecutter.people_export != "excluded" %}
const peopleColumns = vi.fn()
const task = vi.fn()
const taskRuns = vi.fn()
const exporting = { peopleColumns, task, taskRuns }
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({ me, users, labels, groups, accountDeletion, ...exporting }),
}))
{%- else %}
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, users, labels, groups, accountDeletion }) }))
{%- endif %}
{%- if cookiecutter.invitations != "excluded" or cookiecutter.phone != "excluded" %}
const config = vi.hoisted(() => ({
  CONFIG: {
{%- if cookiecutter.invitations != "excluded" %}
    INVITATIONS: { ENABLED: true },
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
    ACCOUNTS: { PHONE: { ENABLED: false } },
{%- endif %}
  },
}))
vi.mock('@/config/public', () => config)
{%- endif %}

const page = (asked: Record<string, string | string[]> = {}) => PeoplePage({ searchParams: Promise.resolve(asked) })

const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent)

describe('PeoplePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, permissions: [] } })
    labels.mockResolvedValue({ data: { results: [] } })
    groups.mockResolvedValue({ data: { results: [] } })
    users.mockResolvedValue({
      data: {
        total_pages: 3,
        results: [
          {
            id: 'u1',
            username: 'alice',
            email: 'alice@x.test',
            is_active: true,
            is_staff: true,
            is_superuser: true,
            last_login: '2026-03-04T12:00:00Z',
            labellings: [
              { label: 'l1', name: 'Partner' },
              { label: 'l2', name: 'Press' },
            ],
          },
          {
            id: 'u2',
            username: 'bob',
            email: 'bob@x.test',
            is_active: false,
            is_staff: false,
            is_superuser: false,
            labellings: [],
          },
        ],
      },
    })
  })

  it.each([{ data: undefined }, { data: { is_staff: false, permissions: [] } }])(
    'is not found for somebody who does not read everybody',
    async (answer) => {
      me.mockResolvedValue(answer)

      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(users).not.toHaveBeenCalled()
    }
  )

  it('offers whoever may send one an announcement to the people found, without how they are sorted', async () => {
    me.mockResolvedValue({ data: { is_staff: true, permissions: ['notifications:send:one_off_notice'] } })

    render(await page({ is_staff: 'true', joined_from: '2026-01-02', ordering: 'email', page: '2' }))
    expect(looks()).toMatchInlineSnapshot(`
      [
{%- if cookiecutter.profile_photo != "excluded" %}
        "Name (sorts) |  |  | ",
{%- else %}
        "Name (sorts) |  |  | font-medium hover:underline",
{%- endif %}
        "Email (sorts) |  |  | ",
        "Status |  |  | text-xs font-medium whitespace-nowrap text-primary-foreground",
        "Last sign-in (sorts) |  | text-muted-foreground | ",
      ]
    `)

    const link = screen.getByRole('link', { name: 'Send an announcement to these people' })
    expect(link.getAttribute('href')).toBe('/announcements/new?is_staff=true&joined_from=2026-01-02')
  })

  it('marks whoever mail comes back from', async () => {
    const people = [
      { id: 'u1', email: 'a@x.test', is_active: true, labellings: [], email_refused_at: '2026-12-26T01:15:00Z' },
      { id: 'u2', email: 'b@x.test', is_active: true, labellings: [], email_refused_at: null },
    ]
    users.mockResolvedValue({ data: { total_pages: 1, results: people } })

    render(await page())

    const marked = screen.getAllByRole('row').map((row) => row.textContent?.includes('Mail comes back'))
    expect(marked).toEqual([false, true, false])
  })

  it('offers nobody else one', async () => {
    render(await page())

    expect(screen.queryByRole('link', { name: 'Send an announcement to these people' })).toBeNull()
  })

  it('lists everybody with their standing, narrowed by the address bar, a page at a time', async () => {
    render(await page({ is_active: 'false', is_staff: 'nonsense', page: '2' }))

    expect(users).toHaveBeenCalledWith({ is_active: false, page: 2, page_size: 25 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('People')
    // The table sits in a panel named as the page is.
    expect(screen.getByRole('region', { name: 'People' })).toBeTruthy()
    // The admin's navigation is the way back, so a list has no link of its own.
    expect(screen.queryByRole('link', { name: 'Back to home' })).toBeNull()
    expect(
      screen.getByText(
        'filters search(Search||Name, username or email)= is_active(Signing in|Any)=Active/Deactivated is_staff(Staff|Any)=Staff/Not staff ' +
          'second_factor(Two-factor|Any)=On/Off email_confirmed(Email address|Any)=Confirmed/Not confirmed ' +
          'email_refused(Mail to them|Any)=Comes back/Arrives ' +
          'joined_from(Joined from|)= joined_until(Joined until|)= used_from(Last used from|)= used_until(Last used until|)= ' +
          'ordering(|)=username/email/created_at/last_login'
      )
    ).toBeTruthy()
    expect(screen.getByText('pages 3')).toBeTruthy()
    const alice = screen.getByRole('link', { name: 'alice' })
    expect(alice.getAttribute('href')).toBe('/people/u1')
    const aliceRow = within(alice.closest('tr') as HTMLElement)
    expect(aliceRow.getByText('alice@x.test')).toBeTruthy()
    expect(aliceRow.getByText('Superuser')).toBeTruthy()
    expect(aliceRow.getByText('Staff')).toBeTruthy()
    expect(aliceRow.queryByText('Deactivated')).toBeNull()
    expect(aliceRow.getByText('Mar 4, 2026')).toBeTruthy()
    expect(aliceRow.getByText('Partner')).toBeTruthy()
    expect(aliceRow.getByText('Press')).toBeTruthy()
    const bobRow = within(screen.getByRole('link', { name: 'bob' }).closest('tr') as HTMLElement)
    expect(bobRow.getByText('Deactivated')).toBeTruthy()
    expect(bobRow.queryByText('Staff')).toBeNull()
    expect(bobRow.queryByText('Superuser')).toBeNull()
    expect(bobRow.getByText('Never')).toBeTruthy()
    expect(headers()).toEqual(['Name', 'Email', 'Status', 'Last sign-in'])
    // Staff alone read people; picking them to act on is for whoever manages them.
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('shows the photo of whoever has one beside their name', async () => {
    vi.stubGlobal('Image', ResolvingImage)
    users.mockResolvedValue({
      data: {
        total_pages: 1,
        results: [
          { id: 'u1', username: 'alice', email: 'alice@x.test', photo: null, labellings: [] },
          { id: 'u2', username: 'bob', email: 'bob@x.test', photo: '/photo?v=1', labellings: [] },
        ],
      },
    })

    render(await page())

    const photoOf = (name: string) => screen.getByRole('link', { name }).closest('td')!.querySelector('img')
    await waitFor(() => expect(photoOf('bob')?.getAttribute('src')).toBe('http://api.example.test/photo?v=1'))
    expect(photoOf('alice')).toBeNull()
    expect(document.querySelector('[data-slot="avatar"]')?.getAttribute('data-size')).toBe('sm')
    vi.unstubAllGlobals()
  })
{%- endif %}

{%- if cookiecutter.phone != "excluded" %}

  it('has a column for phone numbers, and finds people by them, only where accounts have one', async () => {
    config.CONFIG.ACCOUNTS.PHONE.ENABLED = true
    const phoned = { id: 'u1', username: 'alice', email: 'alice@x.test', phone: '+14155550100', labellings: [] }
    users.mockResolvedValue({ data: { total_pages: 1, results: [phoned] } })

    render(await page())

    expect(headers()).toEqual(['Name', 'Email', 'Phone number', 'Status', 'Last sign-in'])
    expect(screen.getAllByRole('cell')[2].textContent).toBe('+14155550100')
    expect(screen.getByText(/search\(Search\|\|Name, email or phone\)/)).toBeTruthy()
    config.CONFIG.ACCOUNTS.PHONE.ENABLED = false
  })
{%- endif %}

  it('lists for whoever may manage people without being staff, each to be picked for acting on several', async () => {
    me.mockResolvedValue({ data: { is_staff: false, permissions: ['users:manage:user'] } })

    render(await page())

    expect(screen.getByRole('link', { name: 'alice' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Pick every row on this page' })).toBeTruthy()
    expect(headers()).toEqual(['', 'Name', 'Email', 'Status', 'Last sign-in'])
    expect(screen.queryByRole('toolbar')).toBeNull()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick bob' }))

    expect((screen.getByRole('checkbox', { name: 'Pick bob' }) as HTMLInputElement).checked).toBe(true)
    expect(within(screen.getByRole('toolbar')).getByText('1 picked')).toBeTruthy()
    expect(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Deactivate' })).toBeTruthy()
    // Deleting is for whoever may delete accounts, which managing them is not.
    expect(within(screen.getByRole('toolbar')).queryByRole('button', { name: 'Delete accounts' })).toBeNull()
    expect(accountDeletion).not.toHaveBeenCalled()
  })

  it.each([
    [{ data: { deletion_mode: 'anonymize' } }, true],
    [{ data: undefined }, false],
  ])('offers deleting the picked accounts as the backend says it deletes: %j', async (answer, offered) => {
    me.mockResolvedValue({ data: { is_staff: false, permissions: ['users:manage:user', 'users:delete:user'] } })
    accountDeletion.mockResolvedValue(answer)

    render(await page())
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick bob' }))

    const toolbar = within(screen.getByRole('toolbar'))
    expect(toolbar.queryByRole('button', { name: 'Delete accounts' }) !== null).toBe(offered)
  })

  it('narrows by label once there are labels, and never before', async () => {
    labels.mockResolvedValue({
      data: {
        results: [
          { slug: 'test-account', name: 'Possible test account' },
          { slug: 'partner', name: 'Partner' },
        ],
      },
    })

    render(await page({ labels: 'partner', labelled: 'false' }))

    expect(labels).toHaveBeenCalledWith({ page_size: 100 })
    expect(users).toHaveBeenLastCalledWith({ labels: ['partner'], page: 1, page_size: 25 })
    expect(document.body.textContent).toContain(
      ' labels(Labels|Everyone)=Possible test account/Partner[Without a label|With any label|With these] second_factor'
    )

    await page({ labels: ['partner', 'test-account'], labels_match: 'all' })
    expect(users).toHaveBeenLastCalledWith(
      expect.objectContaining({ labels: ['test-account', 'partner'], labels_match: 'all' })
    )

    await page({ labelled: 'false' })
    expect(users).toHaveBeenLastCalledWith({ labelled: false, page: 1, page_size: 25 })

    labels.mockResolvedValue({ data: undefined })
    await page({ labels: 'partner', labelled: 'false' })
    expect(users).toHaveBeenLastCalledWith({ page: 1, page_size: 25 })
  })

  it.each([{ data: { total_pages: 0, results: [] } }, { data: undefined }])(
    'says when there is nobody',
    async (answer) => {
      users.mockResolvedValue(answer)

      render(await page())

      expect(screen.getByText('Nobody here.')).toBeTruthy()
      expect(screen.getByText('pages 0')).toBeTruthy()
    }
  )

  it('says nobody matches while a filter narrows the list', async () => {
    users.mockResolvedValue({ data: { total_pages: 0, results: [] } })

    render(await page({ is_staff: 'true' }))

    expect(screen.getByText('Nobody matches these filters.')).toBeTruthy()
  })
{%- if cookiecutter.invitations != "excluded" %}

  it.each([
    [['invitations:issue:invitation'], true, true],
    [['invitations:issue:invitation'], false, false],
    [[], true, false],
  ])(
    'offers an invite, leading to a new invitation, to %j while invitations are on: %s',
    async (permissions, on, offered) => {
      config.CONFIG.INVITATIONS.ENABLED = on
      me.mockResolvedValue({ data: { is_staff: true, permissions } })

      render(await page())

      const invite = screen.queryByRole('link', { name: 'Invite someone' })
      expect(invite?.getAttribute('href') ?? null).toBe(offered ? '/invitations/new' : null)
    }
  )
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}

  describe('exporting them', () => {
    const PERIOD = { effective: 604800, code: 604800, least: null, most: null, forever_allowed: true }
    const COLUMNS = { groups: [{ label: 'Person', columns: [{ key: 'email', label: 'Email' }] }] }
    const last = (more: object = {}) => ({
      id: 'r1',
      state: 'running',
      input: { columns: ['email'], numbered: [], filters: '' },
      may: ['cancel'],
      progress_done: 1,
      progress_total: 2,
      progress_note: '',
      finished_at: null,
      ...more,
    })

    beforeEach(() => {
      me.mockResolvedValue({
        data: { id: 'me', is_staff: true, is_superuser: false, permissions: ['users:export:people'] },
      })
      users.mockResolvedValue({ data: { total_pages: 1, results: [] } })
      peopleColumns.mockResolvedValue({ data: COLUMNS })
      task.mockResolvedValue({ data: { keep_files_for: PERIOD } })
      taskRuns.mockResolvedValue({ data: { results: [] } })
    })

    it('is offered to whoever may, and starts empty the first time', async () => {
      render(await page())
      fireEvent.click(screen.getByRole('button', { name: 'Export' }))
      expect(screen.getByRole('button', { name: 'Person' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Same as last time' })).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
      expect(task).toHaveBeenCalledWith('people.export')
      expect(taskRuns).toHaveBeenCalledWith({ task: 'people.export', person: 'me', page_size: 1 })
    })

    it('shows how far their last one is, and can take it up again', async () => {
      taskRuns.mockResolvedValue({ data: { results: [last()] } })
      render(await page())
      expect(screen.getByRole('status').textContent).toContain('Export of people: Running')
      fireEvent.click(screen.getByRole('button', { name: 'Export' }))
      expect(screen.getByRole('button', { name: 'Same as last time' })).toBeTruthy()
    })

    it('leads to the file of a last one that is ready', async () => {
      const ready = last({ state: 'succeeded', finished_at: '2026-12-27T01:00:00Z', may: ['download'] })
      taskRuns.mockResolvedValue({ data: { results: [ready] } })
      render(await page())
      expect(screen.getByRole('link', { name: 'Download the file' }).getAttribute('href')).toBe('http://files.test/r1')
    })

    it.each([{ data: undefined }, { data: {} }])('starts empty when their last one is not known', async (unknown) => {
      taskRuns.mockResolvedValue(unknown)
      render(await page())
      fireEvent.click(screen.getByRole('button', { name: 'Export' }))
      expect(screen.queryByRole('button', { name: 'Same as last time' })).toBeNull()
    })

    it('is not there when how long files are kept is not known', async () => {
      task.mockResolvedValue({ data: undefined })
      render(await page())
      expect(screen.queryByRole('button', { name: 'Export' })).toBeNull()
    })

    it('is not there for anybody else, nor while it is switched off', async () => {
      peopleColumns.mockResolvedValue({ data: undefined })
      const { unmount } = render(await page())
      expect(screen.queryByRole('button', { name: 'Export' })).toBeNull()
      unmount()
      vi.clearAllMocks()

      me.mockResolvedValue({ data: { id: 'me', is_staff: true, is_superuser: false, permissions: [] } })
      render(await page())
      expect(screen.queryByRole('button', { name: 'Export' })).toBeNull()
      expect(peopleColumns).not.toHaveBeenCalled()
    })
  })
{%- endif %}
})
