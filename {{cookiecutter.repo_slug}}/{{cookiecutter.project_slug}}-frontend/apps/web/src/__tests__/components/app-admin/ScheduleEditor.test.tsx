import { ScheduleEditor } from '@/components/app-admin/ScheduleEditor'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Task = Parameters<typeof ScheduleEditor>[0]['task']
type Schedule = { every: number | null; crontab: string | null }

function task(effective: Schedule, code: Schedule = effective, title: string | null = 'Sweep unused attachments') {
  return { name: 'sweep_unused_attachments', title, may: ['reschedule'], code, effective } as unknown as Task
}

const CRON = { every: null, crontab: '0 3 * * *' }

/** Answers with each status in turn. */
function answering(...statuses: number[]) {
  const fetchMock = vi.fn(async () => new Response('{"detail": "x"}', { status: statuses.shift() }))
  globalThis.fetch = fetchMock
  return fetchMock
}

async function sent(fetchMock: ReturnType<typeof vi.fn>) {
  const request = fetchMock.mock.calls[0][0] as Request
  return {
    method: request.method,
    path: new URL(request.url).pathname,
    ifMatch: request.headers.get('If-Match'),
    key: request.headers.get('Idempotency-Key'),
    body: request.body ? await request.clone().text() : null,
  }
}

async function opened(editing: Task, etag: string | null = '"t-1"') {
  render(<ScheduleEditor task={editing} etag={etag} />)
  await userEvent.click(screen.getByRole('button', { name: 'Change schedule' }))
  return screen.findByRole('region', { name: 'When Sweep unused attachments runs' })
}

describe('ScheduleEditor', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('opens on the crontab it runs at, saying a change outlasts a restart', async () => {
    const form = await opened(task(CRON))

    expect(screen.getByRole('radio', { name: 'At a crontab' })).toHaveProperty('checked', true)
    expect(screen.getByLabelText('Crontab', { exact: true })).toHaveProperty('value', '0 3 * * *')
    expect(form.textContent).toContain('What you save here stays after a restart or a deploy, until you set it back.')
    expect(screen.getByText('Five fields - minute, hour, day, month, weekday - in UTC.')).toBeTruthy()
    // Not moved: there is nothing to set back.
    expect(screen.queryByRole('button', { name: "Back to the code's schedule" })).toBeNull()
  })

  it('opens on how often it runs, in the largest whole unit, named by its name when it has no title', async () => {
    render(<ScheduleEditor task={task({ every: 7200, crontab: null }, undefined, null)} etag={null} />)
    await userEvent.click(screen.getByRole('button', { name: 'Change schedule' }))

    expect(await screen.findByRole('region', { name: 'When sweep_unused_attachments runs' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Every' })).toHaveProperty('checked', true)
    expect(screen.getByLabelText('How many')).toHaveProperty('value', '2')
    expect(screen.getByLabelText('Unit')).toHaveProperty('value', 'hours')
    expect(
      Array.from(screen.getByLabelText('Unit').querySelectorAll('option')).map((option) => option.textContent)
    ).toEqual(['seconds', 'minutes', 'hours', 'days'])
  })

  it('moves it to run every so often, in seconds, against the version it was opened on, and closes', async () => {
    const fetchMock = answering(200)
    await opened(task(CRON))

    await userEvent.click(screen.getByRole('radio', { name: 'Every' }))
    await userEvent.clear(screen.getByLabelText('How many'))
    await userEvent.type(screen.getByLabelText('How many'), '30')
    await userEvent.selectOptions(screen.getByLabelText('Unit'), 'minutes')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await sent(fetchMock)).toMatchObject({
      method: 'PATCH',
      path: '/v0/scheduled-tasks/sweep_unused_attachments/',
      ifMatch: '"t-1"',
      body: JSON.stringify({ every: 1800 }),
    })
    expect(toast.success).toHaveBeenCalledWith('Done.')
    expect(refresh).toHaveBeenCalled()
    await vi.waitFor(() => expect(screen.queryByRole('region')).toBeNull())
  })

  it('moves it to a crontab, trimmed', async () => {
    const fetchMock = answering(200)
    await opened(task({ every: 3600, crontab: null }))

    await userEvent.click(screen.getByRole('radio', { name: 'At a crontab' }))
    await userEvent.type(screen.getByLabelText('Crontab', { exact: true }), ' 15 2 * * * ')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect((await sent(fetchMock)).body).toBe(JSON.stringify({ crontab: '15 2 * * *' }))
  })

  it.each([
    ['nothing', ''],
    ['none', '0'],
    ['a fraction', '1.5'],
  ])('saves no schedule of %s', async (_case, amount) => {
    await opened(task({ every: 60, crontab: null }))

    await userEvent.clear(screen.getByLabelText('How many'))
    if (amount) await userEvent.type(screen.getByLabelText('How many'), amount)

    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true)
  })

  it('asks one kind of schedule at a time, as one named group', async () => {
    await opened(task(CRON))

    expect(screen.getByRole('group', { name: 'When Sweep unused attachments runs' })).toBeTruthy()
    expect(screen.queryByLabelText('How many')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Every' }))
    expect(screen.queryByLabelText('Crontab', { exact: true })).toBeNull()
  })

  it('takes one of a unit, and refuses none even with a crontab still typed', async () => {
    await opened(task(CRON))
    await userEvent.click(screen.getByRole('radio', { name: 'Every' }))

    expect(screen.getByLabelText('How many')).toHaveProperty('value', '1')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', false)
    await userEvent.clear(screen.getByLabelText('How many'))
    await userEvent.type(screen.getByLabelText('How many'), '0')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true)
  })

  it('saves no blank crontab', async () => {
    await opened(task(CRON))

    await userEvent.clear(screen.getByLabelText('Crontab', { exact: true }))
    await userEvent.type(screen.getByLabelText('Crontab', { exact: true }), '   ')

    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true)
  })

  it("sets a moved one back to the code's schedule", async () => {
    const fetchMock = answering(200)
    await opened(task({ every: null, crontab: '15 2 * * *' }, CRON))

    await userEvent.click(screen.getByRole('button', { name: "Back to the code's schedule" }))

    const asked = await sent(fetchMock)
    expect([asked.method, asked.path, asked.body]).toEqual([
      'POST',
      '/v0/scheduled-tasks/sweep_unused_attachments/reset/',
      null,
    ])
    expect(asked.key).toBeTruthy()
    await vi.waitFor(() => expect(screen.queryByRole('region')).toBeNull())
  })

  it.each(['Save', "Back to the code's schedule"])(
    'holds both ways to change it while one is out: %s',
    async (name) => {
      globalThis.fetch = vi.fn(() => new Promise<Response>(() => undefined))
      await opened(task({ every: null, crontab: '15 2 * * *' }, CRON))
      const button = (each: string) => screen.getByRole<HTMLButtonElement>('button', { name: each })

      await userEvent.click(button(name))

      expect([button('Save').disabled, button("Back to the code's schedule").disabled]).toEqual([true, true])
    }
  )

  it('says so when it fails, and reads the page again when somebody changed it since', async () => {
    answering(500)
    await opened(task(CRON))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(toast.error).toHaveBeenCalledWith("That didn't work - try again.")
    expect(screen.getByRole('region')).toBeTruthy()

    answering(412)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
  })
})
