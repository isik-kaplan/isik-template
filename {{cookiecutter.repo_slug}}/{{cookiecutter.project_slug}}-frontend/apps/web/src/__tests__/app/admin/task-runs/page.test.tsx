import { looks } from '@/__tests__/support/looks'
import TaskRunsPage from '@/app/admin/task-runs/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({
  AdminPage: (await import('../shell')).TestAdminPage,
}))
vi.mock('@/components/app/KeepFresh', () => ({ KeepFresh: () => <i data-testid="fresh" /> }))
const ResourcePaginator = vi.fn(async ({ totalPages }: { totalPages: number }) => <p>pages {totalPages}</p>)
vi.mock('@/components/app/ResourcePaginator', () => ({
  ResourcePaginator: (props: { totalPages: number }) => ResourcePaginator(props),
}))
const ResourceFilters = vi.fn((_props: { specs: object[] }) => null)
vi.mock('@/components/app/Filters/ResourceFilters', () => ({
  ResourceFilters: (props: { specs: object[] }) => ResourceFilters(props),
}))
const me = vi.fn()
const tasks = vi.fn()
const user = vi.fn()
const taskRuns = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, tasks, user, taskRuns }) }))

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
const cells = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    )
const page = (asked: Record<string, string> = {}) => TaskRunsPage({ searchParams: Promise.resolve(asked) })

describe('TaskRunsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(SEES)
    tasks.mockResolvedValue({
      data: [
        { name: 'ping', title: 'Check the workers' },
        { name: 'other.task', title: '' },
      ],
    })
    taskRuns.mockResolvedValue({ data: { total_pages: 3, results: [run()] } })
  })

  it.each([{ data: undefined }, STAFF])('is not found for somebody who may not see them', async (nobody) => {
    me.mockResolvedValue(nobody)
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(taskRuns).not.toHaveBeenCalled()
  })

  it('lists each run with its task, who started it, from where and how it went', async () => {
    const more = { id: 'r2', task_name: 'gone', via: 'schedule', person_id: null, queued_at: null, state: 'failed' }
    taskRuns.mockResolvedValue({ data: { total_pages: 3, results: [run(), run(more)] } })

    render(await page())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Task |  | whitespace-normal | font-medium hover:underline",
        "When |  |  | ",
        "Started by |  |  | hover:underline",
        "Started from |  |  | ",
        "State |  |  | text-xs font-medium whitespace-nowrap text-secondary-foreground",
      ]
    `)

    expect(cells().map(([task, , ...rest]) => [task, ...rest])).toEqual([
      ['Check the workers', 'Ada Lovelace', 'The admin', 'Done'],
      ['gone', 'Nobody', 'The schedule', 'Failed'],
    ])
    expect(cells().every(([, when]) => when!.startsWith('Dec 27, 2026'))).toBe(true)
    const [one] = screen.getAllByRole('row').slice(1)
    expect(
      within(one)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/task-runs/r1', '/people/p1'])
    expect(screen.getByText('pages 3')).toBeTruthy()
    // Every run has ended, so nothing will change by itself.
    expect(screen.queryByTestId('fresh')).toBeNull()
  })

  it('says what the page is, and what each column and filter is', async () => {
    render(await page())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Task runs')
    expect(screen.getByTestId('description').textContent).toBe(
      'What ran in the background, who or what started it, and what became of it.'
    )
    expect(screen.getByRole('region', { name: 'Task runs' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Task',
      'When',
      'Started by',
      'Started from',
      'State',
    ])
    expect(ResourceFilters.mock.calls[0][0].specs).toMatchObject([
      { name: 'search', label: 'Search', placeholder: 'Task, person or error' },
      { name: 'task', label: 'Task', anyLabel: 'Any task' },
      { name: 'state', label: 'State', anyLabel: 'Any state' },
      { name: 'via', label: 'Started from', anyLabel: 'Anywhere' },
      { name: 'person', label: 'Started by', anyLabel: 'Anyone', source: 'people' },
      { name: 'queued_from', label: 'From day' },
      { name: 'queued_until', label: 'Until day' },
    ])
  })

  it('keeps itself fresh while one is under way', async () => {
    const results = [run(), run({ id: 'r2', finished_at: null })]
    taskRuns.mockResolvedValue({ data: { total_pages: 1, results } })
    render(await page())
    expect(screen.getByTestId('fresh')).toBeTruthy()
  })

  it('asks for what the address says, naming the person picked', async () => {
    user.mockResolvedValue({ data: { id: 'p1', email: 'ada@example.test', first_name: 'Ada', last_name: 'Lovelace' } })
    taskRuns.mockResolvedValue({ data: undefined })

    render(
      await page({ task: 'ping', state: 'failed', via: 'app', person: 'p1', queued_from: '2026-12-01', page: '2' })
    )

    expect(taskRuns).toHaveBeenCalledWith({
      task: 'ping',
      state: 'failed',
      via: 'app',
      person: 'p1',
      queued_from: '2026-12-01',
      page: 2,
      page_size: 25,
    })
    expect(user).toHaveBeenCalledWith('p1')
    expect(ResourceFilters.mock.calls[0][0].specs[4]).toMatchObject({ valueLabel: 'Ada Lovelace' })
    expect(screen.getByText('No runs match these filters.')).toBeTruthy()
  })

  it('has nothing to show before anything ran', async () => {
    tasks.mockResolvedValue({ data: undefined })
    taskRuns.mockResolvedValue({ data: { total_pages: 0, results: [] } })
    render(await page())
    expect(screen.getByText('Nothing has run yet.')).toBeTruthy()
    expect(user).not.toHaveBeenCalled()
  })

  it.each(['', ['p1', 'p2']])('asks for nobody where the address names no one person: %j', async (person) => {
    render(await page({ person } as unknown as Record<string, string>))
    expect(user).not.toHaveBeenCalled()
  })
})
