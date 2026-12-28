import { looks } from '@/__tests__/support/looks'
import TasksPage from '@/app/admin/tasks/page'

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
const me = vi.fn()
const tasks = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, tasks }) }))

const SEES = { data: { is_staff: true, is_superuser: false, permissions: ['tasks:view:task_run'] } }
const STAFF = { data: { is_staff: true, is_superuser: false, permissions: [] } }
const DAY = 86400
const period = (effective: number | 'forever') => ({
  effective,
  code: effective,
  least: null,
  most: null,
  forever_allowed: true,
})
const task_ = (more: object = {}) => ({
  name: 'ping',
  title: 'Check the workers',
  description: 'Answers.',
  declared: true,
  may_start: false,
  may_configure: false,
  files: false,
  takes: [],
  log: { effective: 'always', code: 'always', choices: ['always'] },
  keep_runs_for: period('forever'),
  keep_files_for: period(7 * DAY),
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

describe('TasksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(SEES)
  })

  it.each([{ data: undefined }, STAFF])('is not found for somebody who may not see runs', async (nobody) => {
    me.mockResolvedValue(nobody)
    await expect(TasksPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(tasks).not.toHaveBeenCalled()
  })

  it('lists each task, what is kept of it and the way to its runs', async () => {
    const undeclared = { name: 'lib.x', title: '', description: '', declared: false, keep_runs_for: null }
    tasks.mockResolvedValue({ data: [task_({ keep_runs_for: period(DAY) }), task_(undeclared)] })

    render(await TasksPage())
    expect(looks()).toMatchInlineSnapshot(`
      [
        "Task |  | whitespace-normal | font-medium hover:underline",
        "Runs written down |  |  | ",
        "Keep runs |  |  | ",
        "Task runs |  | text-right | hover:underline",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tasks')
    expect(screen.getByTestId('description').textContent).toBe(
      'What can run in the background, and which of its runs are kept.'
    )
    expect(screen.getByRole('region', { name: 'Tasks' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Task',
      'Runs written down',
      'Keep runs',
      'Task runs',
    ])
    expect([...document.querySelectorAll('td p')].map((described) => described.textContent)).toEqual(['Answers.'])
    expect(cells()).toEqual([
      ['Check the workersAnswers.', 'Every run', '1 day', 'See its runs'],
      ['lib.x', 'Every run', '', 'See its runs'],
    ])
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/tasks/ping',
      '/task-runs?task=ping',
      '/tasks/lib.x',
      '/task-runs?task=lib.x',
    ])
  })

  it('says so where there are none', async () => {
    tasks.mockResolvedValue({ data: undefined })
    render(await TasksPage())
    expect(screen.getByText('There are no tasks.')).toBeTruthy()
  })
})
