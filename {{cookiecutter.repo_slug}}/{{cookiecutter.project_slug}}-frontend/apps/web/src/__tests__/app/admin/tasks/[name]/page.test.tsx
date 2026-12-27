import { buttonVariants } from '@/components/base/button'

import TaskPage from '@/app/admin/tasks/[name]/page'

import { render, screen } from '@testing-library/react'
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
  AdminPage: (await import('../../shell')).TestAdminPage,
}))
vi.mock('@/components/app/KeepFresh', () => ({ KeepFresh: () => <i data-testid="fresh" /> }))
const me = vi.fn()
const task = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, task }) }))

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
const page = (name = 'ping') => TaskPage({ params: Promise.resolve({ name }) })

describe('TaskPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(SEES)
    task.mockResolvedValue({ data: task_() })
  })

  it.each([{ data: undefined }, STAFF])('is not found for somebody who may not see runs', async (nobody) => {
    me.mockResolvedValue(nobody)
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(task).not.toHaveBeenCalled()
  })

  it('is not found where there is no such task', async () => {
    task.mockResolvedValue({ data: undefined })
    await expect(page('a%2Fb')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(task).toHaveBeenCalledWith('a/b')
  })

  it('says what is kept, with nothing to press for whoever may only look', async () => {
    render(await page())
    expect(document.body.textContent).toContain('Runs aspingRuns written downEvery runKeep runsFor good')
    expect(screen.getByTestId('description').textContent).toBe('Answers.')
    expect(screen.getByRole('link', { name: 'All tasks' }).getAttribute('href')).toBe('/tasks')
    expect(screen.queryByText('Keep files')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByRole('link', { name: 'See its runs' }).className).toBe(
      buttonVariants({ variant: 'outline', size: 'sm' })
    )
    expect(screen.getByRole('link', { name: 'See its runs' }).getAttribute('href')).toBe('/task-runs?task=ping')
  })

  it('starts and changes it for whoever may', async () => {
    task.mockResolvedValue({ data: task_({ may_start: true, may_configure: true, files: true }) })
    render(await page())
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    expect(document.body.textContent).toContain('Keep files7 days')
  })

  it('goes by its name, and says why nothing can be done, where the code does not describe it', async () => {
    const undeclared = { title: '', description: '', declared: false, keep_runs_for: null, keep_files_for: null }
    task.mockResolvedValue({ data: task_({ ...undeclared, files: true }) })
    render(await page())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('ping')
    expect(screen.queryByTestId('description')).toBeNull()
    expect(screen.getByText(/^The code doesn't describe this task/)).toBeTruthy()
    expect(screen.queryByText('Keep runs')).toBeNull()
  })
})
