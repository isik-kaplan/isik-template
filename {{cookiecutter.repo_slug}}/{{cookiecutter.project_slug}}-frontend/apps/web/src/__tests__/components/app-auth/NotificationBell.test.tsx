import { NotificationBell } from '@/components/app-auth/NotificationBell'

import { tellRead } from '@/lib/notificationsRead'

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AT = '2001-01-02T03:04:05Z'
let pathname = '/applications'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
{%- if cookiecutter.offline != "excluded" %}
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => ({ copy: null }) }))
{%- endif %}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function unread(...counts: number[]) {
  const fetchMock = vi.fn(async () => jsonResponse(200, { count: counts.shift() ?? 0, results: [] }))
  globalThis.fetch = fetchMock as never
  return fetchMock
}

const bell = () => screen.getByRole('button', { name: /^Notifications/ })

describe('NotificationBell', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    pathname = '/applications'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('is named plainly while nothing is unread', async () => {
    const fetchMock = unread(0)
    render(<NotificationBell />)

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(bell().getAttribute('aria-label')).toBe('Notifications')
    expect(bell().textContent).toBe('')
    expect(bell().className).toContain('relative')
    expect(bell().className).toContain('size-9')
    expect(bell().className).toContain('hover:bg-muted')
  })

  it('asks for one unread row, since the count comes with it', async () => {
    const fetchMock = unread(0)
    render(<NotificationBell />)

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    const url = new URL(request.url)
    expect(url.pathname).toBe('/v0/notifications/inbox/')
    expect(url.searchParams.get('unread')).toBe('true')
    expect(url.searchParams.get('page_size')).toBe('1')
  })

  it('shows how many are unread, and says it', async () => {
    unread(3)
    render(<NotificationBell />)

    expect(await screen.findByText('3')).toBeTruthy()
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 3 unread')
  })

  it('says one unread in the singular', async () => {
    unread(1)
    render(<NotificationBell />)

    expect(await screen.findByText('1')).toBeTruthy()
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 1 unread')
  })

  it('caps the number shown past 99, while still saying the whole of it', async () => {
    unread(99)
    const { unmount } = render(<NotificationBell />)
    expect(await screen.findByText('99')).toBeTruthy()
    unmount()

    unread(100)
    render(<NotificationBell />)
    expect(await screen.findByText('99+')).toBeTruthy()
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 100 unread')
  })

  it('counts as none when the inbox could not be read', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { count: 2, results: [] }))
      .mockResolvedValueOnce(jsonResponse(500, {}))
    globalThis.fetch = fetchMock as never
    render(<NotificationBell />)
    expect(await screen.findByText('2')).toBeTruthy()

    await act(async () => tellRead('n1', AT))

    await vi.waitFor(() => expect(bell().getAttribute('aria-label')).toBe('Notifications'))
    expect(bell().textContent).toBe('')
  })

  it('counts again on arriving at another page', async () => {
    const fetchMock = unread(2, 0)
    const { rerender } = render(<NotificationBell />)
    expect(await screen.findByText('2')).toBeTruthy()

    pathname = '/profile/notifications'
    rerender(<NotificationBell />)

    await vi.waitFor(() => expect(bell().textContent).toBe(''))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('counts again once something is marked read, and stops listening when gone', async () => {
    const fetchMock = unread(2, 1)
    const { unmount } = render(<NotificationBell />)
    expect(await screen.findByText('2')).toBeTruthy()

    await act(async () => tellRead('n1', AT))

    expect(await screen.findByText('1')).toBeTruthy()
    unmount()
    tellRead('n1', AT)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('drops an answer that arrives after a newer one', async () => {
    const answers: ((response: Response) => void)[] = []
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve))) as never
    const { rerender } = render(<NotificationBell />)
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    pathname = '/profile/notifications'
    rerender(<NotificationBell />)
    await vi.waitFor(() => expect(answers).toHaveLength(2))

    await act(async () => answers[1](jsonResponse(200, { count: 1, results: [] })))
    await act(async () => answers[0](jsonResponse(200, { count: 5, results: [] })))

    expect(bell().textContent).toBe('1')
  })
})

describe('the panel under the bell', () => {
  const originalFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  const item = (id: string, read_at: string | null = null) => ({
    id,
    kind: 'account_changed',
    title: null,
    message: `Notice ${id}`,
    read_at,
    created_at: AT,
    actor: null,
  })

  /** A server holding `items`, which marks them read; `latest` answers for the panel's own list instead. */
  function serve(items: ReturnType<typeof item>[], latest?: () => Promise<Response>) {
    const asked: string[] = []
    globalThis.fetch = vi.fn(async (request: Request) => {
      const { pathname: path, searchParams } = new URL(request.url)
      asked.push(`${request.method} ${path}?${searchParams}`)
      if (request.method === 'POST') {
        const one = items.find(({ id }) => path.includes(`/${id}/`))
        for (const each of one ? [one] : items) each.read_at ??= AT
        return jsonResponse(200, one ?? { marked: items.length })
      }
      if (searchParams.get('unread')) {
        return jsonResponse(200, { count: items.filter((each) => !each.read_at).length, results: [] })
      }
      return latest ? latest() : jsonResponse(200, { count: items.length, results: items })
    }) as never
    return asked
  }

  async function open() {
    render(<NotificationBell />)
    await userEvent.click(bell())
    return within(await screen.findByRole('dialog', { name: 'Notifications' }))
  }

  it('asks for the newest five once opened, and leads to all of them', async () => {
    const asked = serve([item('a'), item('b', AT)])
    const panel = await open()

    expect(await panel.findByText('Notice a')).toBeTruthy()
    expect(panel.getAllByRole('listitem')).toHaveLength(2)
    expect(asked.filter((each) => !each.includes('unread'))).toEqual(['GET /v0/notifications/inbox/?page_size=5'])
    const all = panel.getByRole('link', { name: 'See all' })
    expect(all.getAttribute('href')).toBe('/profile/notifications')
    expect(panel.getAllByRole('link')).toHaveLength(1)
  })

  it('marks one read, here and in the count', async () => {
    serve([item('a'), item('b')])
    const panel = await open()
    await panel.findByText('Notice a')
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 2 unread')

    await userEvent.click(panel.getAllByRole('button', { name: 'Mark read' })[0])

    await vi.waitFor(() => expect(bell().getAttribute('aria-label')).toBe('Notifications, 1 unread'))
    expect(panel.getAllByRole('button', { name: 'Mark read' })).toHaveLength(1)
    expect(panel.getByText('Notice a').className).not.toContain('font-semibold')
  })

  it('marks all of them read, and then no longer offers to', async () => {
    serve([item('a'), item('b')])
    const panel = await open()
    await panel.findByText('Notice a')

    await userEvent.click(panel.getByRole('button', { name: 'Mark all read' }))

    await vi.waitFor(() => expect(panel.queryAllByRole('button', { name: /Mark/ })).toEqual([]))
    expect(bell().getAttribute('aria-label')).toBe('Notifications')
  })

  it('says it is loading, and then that there is nothing', async () => {
    let answer: (response: Response) => void = () => undefined
    serve([], () => new Promise((resolve) => (answer = resolve)))
    const panel = await open()
    expect(panel.getByRole('status').textContent).toBe('Loading…')

    await act(async () => answer(jsonResponse(200, { count: 0, results: [] })))

    expect(panel.getByText('Nothing to tell you yet.')).toBeTruthy()
    expect(panel.queryByText('Loading…')).toBeNull()
  })

  it.each([
    ['refused', async () => jsonResponse(500, {})],
    ['unanswered', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('says so when they are %s', async (_how, latest) => {
    serve([], latest)
    const panel = await open()

    await vi.waitFor(() => expect(panel.getByRole('status').textContent).toBe("Couldn't load them. Try again."))
  })

  it('holds each button down while its own request is on its way', async () => {
    serve([item('a'), item('b')])
    const panel = await open()
    await panel.findByText('Notice a')
    const held = globalThis.fetch
    globalThis.fetch = vi.fn((request: Request) =>
      request.method === 'POST' ? new Promise(() => undefined) : held(request)
    ) as never
    const disabled = () =>
      panel.getAllByRole<HTMLButtonElement>('button', { name: /^Mark/ }).map((each) => each.disabled)

    await userEvent.click(panel.getAllByRole('button', { name: 'Mark read' })[1])
    expect(disabled()).toEqual([false, false, true])

    await userEvent.click(panel.getByRole('button', { name: 'Mark all read' }))
    expect(disabled()[0]).toBe(true)
  })

  it('says when each came under its words, the panel being narrow', async () => {
    serve([item('a')])
    const panel = await open()

    await panel.findByText('Notice a')
    const when = panel.getByRole('listitem').querySelector('time')!
    expect(when.parentElement).toBe(panel.getByText('Notice a').parentElement)
    expect(when.textContent).toBe(
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(AT))
    )
  })
})
