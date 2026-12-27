import { TaskSettingsForm } from '@/components/app-admin/TaskSettingsForm'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

type Task = Parameters<typeof TaskSettingsForm>[0]['task']

const DAY = 86400
const period = (more: object = {}) => ({
  effective: 'forever',
  code: 'forever',
  least: null,
  most: null,
  forever_allowed: true,
  ...more,
})
const task = (more: object = {}) =>
  ({
    name: 'make_report',
    files: true,
    log: { effective: 'always', code: 'always', choices: ['always', 'when_useful'] },
    keep_runs_for: period(),
    keep_files_for: period({ effective: 7 * DAY, code: 7 * DAY, least: DAY, most: 30 * DAY, forever_allowed: false }),
    ...more,
  }) as unknown as Task

const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
const kept = (name: string) => within(screen.getByRole('group', { name }))
const days = (name: string) => kept(name).getByRole('spinbutton') as HTMLInputElement

function answering(status: number) {
  const sent = vi.fn(async (_request: Request) => new Response('{}', { status }))
  globalThis.fetch = sent as unknown as typeof fetch
  return sent
}

describe('TaskSettingsForm', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('opens on what is in force, with what the code allows and says', () => {
    render(<TaskSettingsForm task={task()} />)

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('What is kept')
    expect(kept('Keep runs').getByRole('spinbutton', { name: 'Keep runs: days' })).toBeTruthy()
    expect(kept('Keep files').getByText('days')).toBeTruthy()
    expect((kept('Keep files').getByRole('radio') as HTMLInputElement).checked).toBe(true)
    const log = screen.getByRole('combobox', { name: 'Runs written down' }) as HTMLSelectElement
    expect([log.value, ...[...log.options].map((option) => option.text)]).toEqual([
      'always',
      'Every run',
      'Runs that did something or failed',
    ])
    expect((kept('Keep runs').getByRole('radio', { name: 'For good' }) as HTMLInputElement).checked).toBe(true)
    expect([days('Keep runs').disabled, days('Keep runs').value, days('Keep runs').min, days('Keep runs').max]).toEqual(
      [true, '90', '1', '']
    )
    expect(kept('Keep files').queryByRole('radio', { name: 'For good' })).toBeNull()
    expect([days('Keep files').value, days('Keep files').min, days('Keep files').max]).toEqual(['7', '1', '30'])
    expect(kept('Keep files').getByText('The default: 7 days.')).toBeTruthy()
    expect(save().disabled).toBe(true)
  })

  it('takes a single day, no fewer than the code allows, and the days in the box as they stand', async () => {
    const sent = answering(200)
    const files = period({ effective: 7 * DAY, least: 2 * DAY })
    render(<TaskSettingsForm task={task({ keep_files_for: files })} />)
    expect(days('Keep files').min).toBe('2')
    await userEvent.click(kept('Keep runs').getAllByRole('radio')[0])
    await userEvent.click(save())
    expect(await sent.mock.calls[0][0].json()).toEqual({ keep_runs_for: 90 * DAY })

    await userEvent.clear(days('Keep runs'))
    await userEvent.type(days('Keep runs'), '1')
    expect(save().disabled).toBe(false)
  })

  it('has no files to keep for a task that makes none', () => {
    render(<TaskSettingsForm task={task({ files: false })} />)
    expect(screen.queryByRole('group', { name: 'Keep files' })).toBeNull()
  })

  it('sends only what changed, and reads the page again', async () => {
    const sent = answering(200)
    render(<TaskSettingsForm task={task()} />)

    await userEvent.selectOptions(screen.getByRole('combobox'), 'when_useful')
    await userEvent.click(kept('Keep runs').getAllByRole('radio')[0])
    await userEvent.clear(days('Keep runs'))
    // Nothing typed is no number of days.
    expect(save().disabled).toBe(true)
    await userEvent.type(days('Keep runs'), '30')
    await userEvent.click(save())

    const [request] = sent.mock.calls[0]
    expect([request.method, new URL(request.url).pathname]).toEqual(['PATCH', '/v0/tasks/make_report/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({ log: 'when_useful', keep_runs_for: 30 * DAY })
    expect(toast.success).toHaveBeenCalledWith('Task changed.')
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('goes back to for good, and to the days it had', async () => {
    const sent = answering(200)
    render(<TaskSettingsForm task={task({ keep_runs_for: period({ effective: 14 * DAY }) })} />)
    expect(days('Keep runs').value).toBe('14')

    await userEvent.click(kept('Keep runs').getByRole('radio', { name: 'For good' }))
    await userEvent.click(kept('Keep runs').getAllByRole('radio')[0])
    expect(save().disabled).toBe(true)
    await userEvent.click(kept('Keep runs').getByRole('radio', { name: 'For good' }))
    await userEvent.clear(days('Keep files'))
    await userEvent.type(days('Keep files'), '9')
    await userEvent.click(save())

    expect(await sent.mock.calls[0][0].json()).toEqual({ keep_runs_for: 'forever', keep_files_for: 9 * DAY })
  })

  it('says so when it was not saved, and keeps what was picked', async () => {
    answering(500)
    render(<TaskSettingsForm task={task()} />)
    await userEvent.selectOptions(screen.getByRole('combobox'), 'when_useful')
    await userEvent.click(save())

    expect(toast.error).toHaveBeenCalledWith("The task wasn't changed - try again.")
    expect(router.refresh).not.toHaveBeenCalled()
    expect(save().disabled).toBe(false)
  })
})
