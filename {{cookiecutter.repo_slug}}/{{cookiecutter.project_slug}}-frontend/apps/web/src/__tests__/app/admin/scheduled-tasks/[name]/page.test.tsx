import ScheduledTaskPage from '@/app/admin/scheduled-tasks/[name]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/ScheduleEditor', () => ({
  ScheduleEditor: ({ task, etag }: { task: { name: string }; etag: string }) => (
    <p>
      move {task.name} at {etag}
    </p>
  ),
}))
vi.mock('@/components/app-admin/ScheduledTaskActions', () => ({
  ScheduledTaskActions: ({ task }: { task: { name: string } }) => <p>actions for {task.name}</p>,
}))
const me = vi.fn()
const scheduledTask = vi.fn()
const scheduledTaskHistory = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, scheduledTask, scheduledTaskHistory }) }))

const TASK = {
  name: 'users.tasks.clear expired',
  title: 'Clear expired tokens',
  description: 'Deletes expired tokens.',
  last_error: null,
  may: ['view', 'pause'],
  effective: { every: 3600, crontab: null, paused: true },
}
const response = new Response(null, { headers: { ETag: '"t-1"' } })
const PAUSED = {
  event_id: 1,
  action: 'update',
  changes: { paused: [false, true] },
  event_created_at: '2027-01-02T10:00:00Z',
}

// One of each action, so every label is read.
const ALSO = [
  { event_id: 8, action: 'insert', changes: {}, event_created_at: '2027-01-01T10:00:00Z' },
  { event_id: 9, action: 'delete', changes: {}, event_created_at: '2027-01-03T10:00:00Z' },
]
const actions = () =>
  within(screen.getByRole('region', { name: 'History' }))
    .getAllByRole('row')
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

const page = () => ScheduledTaskPage({ params: Promise.resolve({ name: 'users.tasks.clear%20expired' }) })
const detail = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('ScheduledTaskPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    scheduledTask.mockResolvedValue({ data: TASK, response })
    scheduledTaskHistory.mockResolvedValue({ data: { results: [PAUSED, ...ALSO] } })
  })

  it('shows what the task does, when it runs, and who paused, moved or ran it', async () => {
    render(await page())

    expect(scheduledTask).toHaveBeenCalledWith('users.tasks.clear expired')
    expect(scheduledTaskHistory).toHaveBeenCalledWith('users.tasks.clear expired')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Clear expired tokens')
    expect(screen.getByTestId('description').textContent).toBe('Deletes expired tokens.')
    expect(screen.getByRole('link', { name: 'Scheduled tasks' }).getAttribute('href')).toBe('/scheduled-tasks')
    expect(detail('Runs as')).toBe('users.tasks.clear expired')
    expect(detail('Schedule')).toBe('Every hour · Paused')
    const [row] = within(screen.getByRole('region', { name: 'History' })).getAllByRole('row')
    expect(within(row).getAllByRole('cell')[1].textContent).toBe('paused')
    expect(actions()).toEqual(['Changed', 'Created', 'Deleted'])
    expect(screen.queryByText('Last error')).toBeNull()
  })

  it.each([
    ['nothing', 'without the permission', [], ['view', 'reschedule'], []],
    ['what may be done', 'with it', ['scheduling:manage:scheduled_task'], ['view', 'pause'], ['actions']],
    [
      'a schedule change too',
      'where the task may be moved',
      ['scheduling:manage:scheduled_task'],
      ['reschedule'],
      ['move', 'actions'],
    ],
  ])('offers staff %s %s', async (_what, _when, permissions, may, offered) => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions } })
    scheduledTask.mockResolvedValue({ data: { ...TASK, may }, response })

    render(await page())

    const all = {
      move: 'move users.tasks.clear expired at "t-1"',
      actions: 'actions for users.tasks.clear expired',
    }
    expect(screen.queryAllByText(/^(move|actions for) /).map((each) => each.textContent)).toEqual(
      offered.map((each) => all[each as keyof typeof all])
    )
  })

  it('names an untitled task by its name, and shows the error its last run ended in', async () => {
    scheduledTask.mockResolvedValue({
      data: {
        ...TASK,
        title: null,
        description: null,
        last_error: 'OperationalError: refused',
        effective: { every: null, crontab: '30 4 * * *', paused: false },
      },
    })
    scheduledTaskHistory.mockResolvedValue({ data: undefined })

    render(await page())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('users.tasks.clear expired')
    expect(screen.queryByTestId('description')).toBeNull()
    expect(screen.getByText('Last error').nextElementSibling?.textContent).toBe('OperationalError: refused')
    expect(detail('Schedule')).toBe('At 30 4 * * * (cron, UTC)')
    expect(screen.getByText('No changes recorded.')).toBeTruthy()
  })

  it.each([
    ['nobody asking', { data: undefined }, { data: TASK }],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }, { data: TASK }],
    [
      'a task that is not there',
      { data: { is_staff: true, is_superuser: false, permissions: [] } },
      { data: undefined },
    ],
  ])('is not found for %s', async (_case, asking, task) => {
    me.mockResolvedValue(asking)
    scheduledTask.mockResolvedValue(task)

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
