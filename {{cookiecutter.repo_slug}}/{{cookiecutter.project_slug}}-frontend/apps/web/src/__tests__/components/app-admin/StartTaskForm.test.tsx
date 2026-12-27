import { StartTaskForm, valueOf } from '@/components/app-admin/StartTaskForm'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

type Task = Parameters<typeof StartTaskForm>[0]['task']
const task = (...takes: [string, boolean, boolean][]) =>
  ({
    name: 'send_report',
    takes: takes.map(([name, required, secret]) => ({ name, required, secret })),
  }) as unknown as Task
const start = () => screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement

function answering(status: number) {
  const sent = vi.fn(async (_request: Request) => new Response('{"id": "r9"}', { status }))
  globalThis.fetch = sent as unknown as typeof fetch
  return sent
}

describe('StartTaskForm', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it.each([
    ['3', 3],
    ['true', true],
    ['["a"]', ['a']],
    ['3 days', '3 days'],
  ])('reads %s as what it is', (typed, value) => {
    expect(valueOf(typed)).toEqual(value)
  })

  it('starts one that takes nothing at a press, and goes to its run', async () => {
    const sent = answering(201)
    render(<StartTaskForm task={task()} />)
    expect(screen.queryByText(/JSON/)).toBeNull()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Start it now')

    await userEvent.click(start())

    const [request] = sent.mock.calls[0]
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/task-runs/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({ task: 'send_report', kwargs: {} })
    expect(toast.success).toHaveBeenCalledWith('Started.')
    expect(router.push).toHaveBeenCalledWith('/task-runs/r9')
  })

  it('waits for what it needs, and leaves out what was left empty', async () => {
    const sent = answering(201)
    render(<StartTaskForm task={task(['week', true, false], ['note', false, false], ['key', false, true])} />)
    expect(screen.getByText(/JSON/)).toBeTruthy()
    // A secret would be written down, so it is not asked for.
    expect(screen.queryByLabelText('key')).toBeNull()
    expect(start().disabled).toBe(true)

    await userEvent.type(screen.getByLabelText('week'), '52')
    await userEvent.type(screen.getByLabelText('note'), 'x')
    await userEvent.clear(screen.getByLabelText('note'))
    await userEvent.click(start())

    expect(await sent.mock.calls[0][0].json()).toEqual({ task: 'send_report', kwargs: { week: 52 } })
  })

  it('cannot start one that needs a secret', () => {
    render(<StartTaskForm task={task(['key', true, true])} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('It needs something secret, so it can only be started by the code.')).toBeTruthy()
  })

  it('says so when it did not start', async () => {
    answering(500)
    render(<StartTaskForm task={task()} />)
    await userEvent.click(start())
    expect(toast.error).toHaveBeenCalledWith("It wasn't started - try again.")
    expect(router.push).not.toHaveBeenCalled()
    expect(start().disabled).toBe(false)
  })
})
