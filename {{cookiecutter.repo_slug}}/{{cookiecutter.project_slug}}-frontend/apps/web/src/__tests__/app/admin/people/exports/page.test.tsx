import { buttonVariants } from '@/components/base/button'

import { looks } from '@/__tests__/support/looks'
import PeopleExportsPage from '@/app/admin/people/exports/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('@/lib/runFiles', () => ({ runFiles: async () => (id: string) => `http://files.test/${id}` }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({
  AdminPage: (await import('../../shell')).TestAdminPage,
}))
vi.mock('@/components/app/KeepFresh', () => ({ KeepFresh: () => <i data-testid="fresh" /> }))
const ResourcePaginator = vi.fn(async ({ totalPages }: { totalPages: number }) => <p>pages {totalPages}</p>)
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: (props: { totalPages: number }) => ResourcePaginator(props),
}))
const me = vi.fn()
const taskRuns = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, taskRuns }) }))

const SEES = { data: { id: 'me', is_staff: true, is_superuser: false, permissions: ['tasks:view:task_run'] } }
const STAFF = { data: { id: 'me', is_staff: true, is_superuser: false, permissions: [] } }
const run = (more: object = {}) => ({
  id: 'r1',
  task_name: 'ping',
  task_id: 't1',
  parent_id: null,
  may: [],
  state: 'succeeded',
  via: 'admin',
  person_id: 'p1',
  person_name: 'Ada Lovelace',
  impersonator_id: null,
  impersonator_name: '',
  input: {},
  input_hidden: false,
  result: null,
  error: '',
  attempts: 1,
  progress_done: null,
  progress_total: null,
  progress_note: '',
  cancel_asked_at: null,
  has_file: false,
  file_expires_at: null,
  queued_at: '2026-12-27T01:00:00Z',
  started_at: '2026-12-27T01:00:01Z',
  finished_at: '2026-12-27T01:00:13Z',
  ...more,
})
const HALF = { progress_done: 1, progress_total: 2 }
const cells = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    )
const page = (asked: Record<string, string> = {}) => PeopleExportsPage({ searchParams: Promise.resolve(asked) })

describe('PeopleExportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { ...STAFF.data, permissions: ['users:export:people'] } })
  })

  it.each([{ data: undefined }, STAFF])(
    'is not found for somebody who may neither export nor see runs',
    async (nobody) => {
      me.mockResolvedValue(nobody)
      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(taskRuns).not.toHaveBeenCalled()
    }
  )

  it('lists who exported how many, with the file for whoever may have it', async () => {
    const until = '2027-01-03T01:00:00Z'
    taskRuns.mockResolvedValue({
      data: {
        total_pages: 2,
        results: [
          run({ result: { rows: 1204 }, has_file: true, file_expires_at: until, may: ['download'] }),
          run({ id: 'r2', result: {}, person_name: '', has_file: true, may: [] }),
          run({ ...HALF, id: 'r3', state: 'running', finished_at: null, queued_at: null, may: ['cancel'] }),
        ],
      },
    })

    const { container } = render(await page({ page: '2' }))
    // Nothing narrows it, so no filter row is drawn, not even an empty one.
    expect(container.querySelector('.items-end')).toBeNull()
    expect(looks()).toMatchInlineSnapshot(`
      [
        "When |  |  | ",
        "Started by |  |  | ",
        "People |  |  | ",
        "State |  |  | text-xs font-medium whitespace-nowrap text-secondary-foreground",
        "File kept until |  |  | ",
        "Download the file |  | text-right | text-sm font-medium whitespace-nowrap",
      ]
    `)

    expect(taskRuns).toHaveBeenCalledWith({ task: 'people.export', page: 2, page_size: 25 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Exports of people')
    expect(screen.getByTestId('description').textContent).toBe(
      'Who exported people, and when. Only whoever made a file can download it.'
    )
    expect(screen.getByRole('link', { name: 'People' }).getAttribute('href')).toBe('/people')
    expect(screen.getByRole('region', { name: 'Exports of people' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'When',
      'Started by',
      'People',
      'State',
      'File kept until',
      'Download the file',
    ])
    expect(screen.getByRole('progressbar', { name: 'Export people' })).toBeTruthy()
    const rows = cells()
    expect(rows.map(([when]) => when!.slice(0, 18))).toEqual(Array(3).fill('Dec 27, 2026, 1:00'))
    expect(rows.map(([, who, how, state]) => [who, how, state])).toEqual([
      ['Ada Lovelace', '1,204', 'Done'],
      ['Nobody', '', 'Done'],
      ['Ada Lovelace', '', 'Running1 of 2'],
    ])
    expect(rows[0][4]).toContain('Jan 3, 2027')
    expect(rows.map((row) => row[4]).slice(1)).toEqual(['For good', ''])
    expect(rows.map((row) => row[5])).toEqual(['Download the file', '', 'Stop'])
    expect(screen.getByRole('link', { name: 'Download the file' }).className).toBe(
      buttonVariants({ variant: 'outline', size: 'sm' })
    )
    expect(screen.getByRole('link', { name: 'Download the file' }).getAttribute('href')).toBe('http://files.test/r1')
    expect(screen.getByText('pages 2')).toBeTruthy()
  })

  it('shows them to whoever sees every run, and says so when there are none', async () => {
    me.mockResolvedValue(SEES)
    taskRuns.mockResolvedValue({ data: undefined })
    render(await page())
    expect(screen.getByText('Nobody has exported people yet.')).toBeTruthy()
  })
})
