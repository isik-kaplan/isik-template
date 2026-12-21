import ScheduledTasksPage from '@/app/admin/scheduled-tasks/page'

import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  // For the bulk actions, a client component on the page.
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/ScheduledTaskAbout', () => ({
  ScheduledTaskAbout: ({ task }: { task: { name: string; title: string | null } }) => <b>{task.title ?? task.name}</b>,
}))
vi.mock('@/components/app-admin/ScheduledTaskActions', () => ({
  ScheduledTaskActions: ({ task, etag }: { task: { name: string }; etag?: string }) => (
    <p>
      actions for {task.name}
      {etag && ` at ${etag}`}
    </p>
  ),
}))
const me = vi.fn()
const scheduledTasks = vi.fn()
const scheduledTask = vi.fn(async (name: string) => ({
  response: new Response(null, { headers: { ETag: `"${name}-1"` } }),
}))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, scheduledTasks, scheduledTask }) }))

const STAFF = { data: { is_staff: true, is_superuser: false, permissions: ['scheduling:manage:scheduled_task'] } }
const task = (
  name: string,
  effective: object,
  lastRunAt: string | null = null,
  said: { title: string | null; description: string | null } = { title: null, description: null },
  may: string[] = ['view', 'pause'],
  code?: object
) => ({
  name,
  ...said,
  may,
  code: { every: null, crontab: null, paused: false, ...(code ?? effective) },
  effective: { every: null, crontab: null, paused: false, ...effective },
  last_run_at: lastRunAt,
})

describe('ScheduledTasksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(STAFF)
  })

  it('lists each task with its schedule, whether it is paused, and when it last ran', async () => {
    scheduledTasks.mockResolvedValue({
      data: {
        results: [
          task('clear_expired_tokens', { crontab: '30 4 * * *' }, '2026-11-25T04:30:00Z', {
            title: 'Clear expired tokens',
            description: 'Deletes expired tokens.',
          }),
          task('isik.features.sweep', { every: 3600, paused: true }),
        ],
      },
    })

    render(await ScheduledTasksPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Scheduled tasks')
    // The table sits in a panel named as the page is.
    expect(screen.getByRole('region', { name: 'Scheduled tasks' })).toBeTruthy()
    expect(screen.getByTestId('description').textContent).toBe(
      "What the scheduler runs, and when. A paused task waits until it's resumed; running one now doesn't move its schedule."
    )
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      '',
      'Task',
      'Schedule',
      'Last run',
      '',
    ])
    // Every task here may be paused, so every one is picked.
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Pick every row on this page',
      'Pick clear_expired_tokens',
      'Pick isik.features.sweep',
    ])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick every row on this page' }))
    expect(within(screen.getByRole('toolbar')).getByText('2 picked')).toBeTruthy()
    expect(
      screen.getAllByRole('row').map((row) =>
        within(row)
          .queryAllByRole('cell')
          // After the box that picks the row.
          .slice(1)
          .map((cell) => cell.textContent)
      )
    ).toEqual([
      [],
      [
        // Its title alone: what it does and the name it runs under wait behind it.
        'Clear expired tokens',
        'At 30 4 * * * (cron, UTC)',
        'Last run Nov 25, 2026, 4:30 AM UTC',
        'actions for clear_expired_tokens',
      ],
      ['isik.features.sweep', 'Every hour · Paused', 'Not run yet', 'actions for isik.features.sweep'],
    ])
    expect(screen.queryByText('Deletes expired tokens.')).toBeNull()
    // Sent but never taken up: no line for how long it took.
    expect(screen.getByText('Last run Nov 25, 2026, 4:30 AM UTC').parentElement?.children).toHaveLength(1)
  })

  it('says how long the last run took, from when a worker took it up, and flags one that failed or has no end', async () => {
    const run = (name: string, finished: string | null, outcome: string | null) => ({
      ...task(name, { every: 3600 }, '2026-11-25T04:29:00Z'),
      last_started_at: '2026-11-25T04:30:00Z',
      last_finished_at: finished,
      last_outcome: outcome,
    })
    scheduledTasks.mockResolvedValue({
      data: {
        results: [
          run('quick', '2026-11-25T04:30:01.200Z', 'succeeded'),
          run('broken', '2026-11-25T04:33:12Z', 'failed'),
          run('stuck', null, null),
        ],
      },
    })

    render(await ScheduledTasksPage())

    const lastRun = (name: string) => within(screen.getByText(name).closest('tr')!).getAllByRole('cell')[3]
    // The worker's start, not when beat sent it a minute earlier.
    expect(lastRun('quick').textContent).toBe('Last run Nov 25, 2026, 4:30 AM UTCtook 1.2 sec')
    expect(lastRun('broken').textContent).toBe('Last run Nov 25, 2026, 4:30 AM UTCtook 3 min 12 secFailed')
    expect(within(lastRun('broken')).getByText('Failed').className).toContain('bg-destructive')
    expect(lastRun('stuck').textContent).toBe('Last run Nov 25, 2026, 4:30 AM UTCNot finished')
    expect(within(lastRun('stuck')).getByText('Not finished').className).not.toContain('bg-destructive')
    expect(within(lastRun('stuck')).getByText('Not finished').className).toContain('border-border')
  })

  it('shows staff without the permission the tasks, and nothing to do to them', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    scheduledTasks.mockResolvedValue({ data: { results: [task('clear_expired_tokens', { crontab: '30 4 * * *' })] } })

    render(await ScheduledTasksPage())

    expect(screen.getByText('clear_expired_tokens')).toBeTruthy()
    expect(screen.queryByText('actions for clear_expired_tokens')).toBeNull()
    expect(screen.getAllByRole('columnheader')).toHaveLength(3)
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it.each([
    ['tasks that could not be read', { data: undefined }],
    ['no tasks', { data: { results: [] } }],
  ])('says nothing is scheduled for %s', async (_case, read) => {
    scheduledTasks.mockResolvedValue(read)

    render(await ScheduledTasksPage())

    expect(screen.getByText('Nothing is scheduled.')).toBeTruthy()
  })

  it.each([
    ['nobody asking', { data: undefined }],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }],
  ])('is not found for %s', async (_case, asking) => {
    me.mockResolvedValue(asking)

    await expect(ScheduledTasksPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(scheduledTasks).not.toHaveBeenCalled()
  })

  it('asks the version of each task staff may move, and says where a moved one was', async () => {
    scheduledTasks.mockResolvedValue({
      data: {
        results: [
          task('sweep_unused_attachments', { crontab: '15 2 * * *' }, null, undefined, ['view', 'reschedule'], {
            crontab: '0 3 * * *',
          }),
          task('isik.features.sweep', { every: 3600 }, null, undefined, ['view', 'run_now']),
        ],
      },
    })

    render(await ScheduledTasksPage())

    expect(scheduledTask.mock.calls).toEqual([['sweep_unused_attachments']])
    expect(screen.getByText('actions for sweep_unused_attachments at "sweep_unused_attachments-1"')).toBeTruthy()
    expect(screen.getByText('actions for isik.features.sweep')).toBeTruthy()
    expect(screen.getByText('Moved from: At 0 3 * * * (cron, UTC)').className).toBe('block text-muted-foreground')
    expect(screen.queryAllByText(/Moved from/)).toHaveLength(1)
    // One that may only be moved has nothing a bulk action does to it.
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Pick every row on this page',
      'Pick isik.features.sweep',
    ])
  })

  it('asks no version for staff who may not change anything', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    scheduledTasks.mockResolvedValue({
      data: { results: [task('sweep_unused_attachments', { crontab: '0 3 * * *' }, null, undefined, ['reschedule'])] },
    })

    render(await ScheduledTasksPage())

    expect(scheduledTask).not.toHaveBeenCalled()
  })
})
