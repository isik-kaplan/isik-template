import { buttonVariants } from '@/components/base/button'

import { looks } from '@/__tests__/support/looks'
import TaskRunPage from '@/app/admin/task-runs/[id]/page'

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
const me = vi.fn()
const taskRun = vi.fn()
const task = vi.fn()
const taskRuns = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, taskRun, task, taskRuns }) }))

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
const page = () => TaskRunPage({ params: Promise.resolve({ id: 'r1' }) })
const shown = () => document.body.textContent

describe('TaskRunPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(SEES)
    taskRun.mockResolvedValue({ data: run() })
    task.mockResolvedValue({ data: { name: 'ping', title: 'Check the workers', description: 'Answers.' } })
    taskRuns.mockResolvedValue({ data: { results: [] } })
  })

  it.each([{ data: undefined }, STAFF])('is not found for somebody who may not see runs', async (nobody) => {
    me.mockResolvedValue(nobody)
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(taskRun).not.toHaveBeenCalled()
  })

  it('is not found where there is no such run', async () => {
    taskRun.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('says what an ended run was given and what came of it', async () => {
    taskRun.mockResolvedValue({ data: run({ input: { week: 52 }, result: { sent: 3 } }) })
    render(await page())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Check the workers')
    expect(screen.getByText('Done')).toBeTruthy()
    expect(shown()).toContain('"week": 52')
    expect(shown()).toContain('"sent": 3')
    expect(shown()).toContain('12 sec')
    expect(screen.getByRole('link', { name: 'Ada Lovelace' }).getAttribute('href')).toBe('/people/p1')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByTestId('description').textContent).toBe('Answers.')
    expect(screen.getByRole('link', { name: 'All task runs' }).getAttribute('href')).toBe('/task-runs')
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(
      expect.arrayContaining(['What it was given', 'What came of it'])
    )
    for (const told of [
      'Started fromThe admin',
      'Asked forDec 27, 2026, 1:00:00',
      'StartedDec 27, 2026, 1:00:01',
      'EndedDec 27, 2026, 1:00:13',
      'Took12 sec',
      'Runs asping',
    ]) {
      expect(shown()).toContain(told)
    }
    expect(screen.getByRole('link', { name: 'ping' }).getAttribute('href')).toBe('/tasks/ping')
    for (const absent of ['Attempts', 'Acted by', 'What went wrong', 'File kept until', 'Tasks it started']) {
      expect(screen.queryByText(absent)).toBeNull()
    }
    expect(taskRuns).toHaveBeenCalledWith({ parent: 't1' })
  })

  it('offers what may be done to it', async () => {
    const file = { has_file: true, file_expires_at: null, may: ['cancel', 'run_again', 'download'] }
    taskRun.mockResolvedValue({ data: run({ ...file, finished_at: null, cancel_asked_at: '2026-12-27T01:00:05Z' }) })
    render(await page())

    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Run again' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Download the file' }).className).toBe(buttonVariants({ size: 'sm' }))
    const file_link = screen.getByRole<HTMLAnchorElement>('link', { name: 'Download the file' })
    expect(file_link.href).toBe('http://files.test/r1')
    expect(shown()).toContain('File kept untilFor good')
    expect(screen.getByRole('status').textContent).toBe('Asked to stop. It ends at its next step.')
  })

  it('says nothing of stopping one that has ended, or that nobody asked to stop', async () => {
    taskRun.mockResolvedValue({ data: run({ cancel_asked_at: '2026-12-27T01:00:05Z' }) })
    const { unmount } = render(await page())
    expect(screen.queryByRole('status')).toBeNull()
    unmount()
    taskRun.mockResolvedValue({ data: run({ finished_at: null }) })
    render(await page())
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByText('What came of it')).toBeNull()
  })

  it('says until when a file is kept, and offers it to nobody who may not have it', async () => {
    taskRun.mockResolvedValue({ data: run({ has_file: true, file_expires_at: '2027-01-03T01:00:00Z' }) })
    render(await page())
    expect(shown()).toContain('Jan 3, 2027')
    expect(screen.queryByText('Download the file')).toBeNull()
  })

  it('says what went wrong, after how many attempts, and who really acted', async () => {
    const support = { impersonator_id: 's1', impersonator_name: 'Sam Support' }
    taskRun.mockResolvedValue({ data: run({ state: 'failed', error: 'Boom', attempts: 3, ...support }) })
    render(await page())
    expect(screen.getByText('Boom')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'What went wrong' })).toBeTruthy()
    expect(shown()).toContain('Acted bySam Support')
    expect(shown()).toContain('Attempts3')
    expect(screen.getByRole('link', { name: 'Sam Support' }).getAttribute('href')).toBe('/people/s1')
  })

  it('names none it sent where those could not be read', async () => {
    taskRuns.mockResolvedValue({ data: undefined })
    render(await page())
    expect(screen.queryByText('Tasks it started')).toBeNull()
  })

  it('links the run that sent it and those it sent, and hides an input nobody described', async () => {
    task.mockResolvedValue({ data: undefined })
    taskRuns.mockResolvedValue({ data: { results: [run({ id: 'r3', task_name: 'child', state: 'failed' })] } })
    const never = { queued_at: null, started_at: null, finished_at: null }
    taskRun.mockResolvedValue({
      data: run({ via: 'task', parent_id: 'r0', input_hidden: true, person_id: null, ...never }),
    })
    render(await page())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('ping')
    expect(screen.getByRole('link', { name: 'Another task' }).getAttribute('href')).toBe('/task-runs/r0')
    expect(screen.getByRole('region', { name: 'Tasks it started' })).toBeTruthy()
    expect(screen.queryByTestId('description')).toBeNull()
    expect(looks()).toMatchInlineSnapshot(`
      [
        " |  |  | font-medium hover:underline",
        " |  | text-right | text-xs font-medium whitespace-nowrap text-white",
      ]
    `)
    expect(screen.getByRole('link', { name: 'child' }).getAttribute('href')).toBe('/task-runs/r3')
    expect(within(screen.getByRole('table')).getByText('Failed')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'What it was given' })).toBeTruthy()
    expect(screen.getByText('Not kept: nobody has said which of it is secret.')).toBeTruthy()
    expect(shown()).toContain('Started byNobody')
    for (const absent of ['Asked for', 'Started', 'Ended', 'Took']) {
      expect(screen.queryByText(absent, { exact: true })).toBeNull()
    }
  })
})
