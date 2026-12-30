import { InboxHeader } from '@/components/app-auth/InboxHeader'

import { onRead, tellRead } from '@/lib/notificationsRead'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
let search = ''
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/profile/notifications',
  useSearchParams: () => new URLSearchParams(search),
}))
{%- if cookiecutter.offline != "excluded" %}
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => ({ copy: null }) }))
{%- endif %}

const originalFetch = globalThis.fetch
const answers = (status: number) => {
  globalThis.fetch = vi.fn(async () => new Response('{}', { status, headers: { 'Content-Type': 'application/json' } }))
}
const COUNTS = { total: 5, unread: 2, counts: {} } as never
const TOPICS = [{ label: 'Security', count: 3, holds: { topic: 'security' } }]
const header = (unread: number, counts: typeof COUNTS | undefined = COUNTS) => (
  <InboxHeader unread={unread} counts={counts} topics={TOPICS} />
)
const chips = () => screen.getAllByRole('button', { pressed: undefined }).map(({ textContent }) => textContent)

describe('InboxHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = ''
  })
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('names the page, and each way to narrow it with how many it would show', async () => {
    render(header(2))

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Notifications')
    expect(screen.getByText("What you've been told.")).toBeTruthy()
    expect(chips()).toEqual(expect.arrayContaining(['All5', 'Unread2', 'Security3']))
    await userEvent.click(screen.getByRole('button', { name: /^Unread/ }))
    expect(push).toHaveBeenCalledWith('/profile/notifications?unread=true')
  })

  it('counts nothing where the API did not', () => {
    render(header(0, null as never))

    expect(chips()).toEqual(expect.arrayContaining(['All', 'Unread', 'Security3']))
  })

  it('marks them all read, holding its button meanwhile, and tells the page', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)))
    const told = vi.fn()
    const stop = onRead(told)
    render(header(2))
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Mark all read' })
    await userEvent.click(button)
    expect(button.disabled).toBe(true)
    await act(async () => answer(new Response('{}', { status: 200 })))
    stop()

    expect(told).toHaveBeenCalledExactlyOnceWith(null, expect.any(String))
    expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull()
    expect(chips()).toContain('Unread0')
  })

  it('says so when that fails', async () => {
    answers(500)
    render(header(1))
    await userEvent.click(screen.getByRole('button', { name: 'Mark all read' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't mark it read. Try again.")
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Mark all read' }).disabled).toBe(false)
  })

  it('counts one fewer as one is read, never below none, and anew when the server does', () => {
    const { rerender } = render(header(1))
    act(() => tellRead('n1', '2001-01-02T03:04:05Z'))
    expect(chips()).toContain('Unread1')
    expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull()
    act(() => tellRead('n2', '2001-01-02T03:04:05Z'))
    act(() => tellRead('n3', '2001-01-02T03:04:05Z'))
    expect(chips()).toContain('Unread0')

    rerender(header(4))
    expect(screen.getByRole('button', { name: 'Mark all read' })).toBeTruthy()
  })

  it("marks the days of the reader's own time zone that have something", async () => {
    const fetched = vi.fn(async (_request: Request) => Response.json({ days: [] }))
    globalThis.fetch = fetched as never
    render(header(0))
    await userEvent.click(screen.getByRole('button', { name: 'Any day' }))

    const [request] = fetched.mock.calls[0]
    expect(request.url).toMatch(/\/v0\/notifications\/inbox\/days\/\?month=\d{4}-\d\d-01$/)
    expect(request.headers.get('X-Time-Zone')).toBeTruthy()
  })
})
