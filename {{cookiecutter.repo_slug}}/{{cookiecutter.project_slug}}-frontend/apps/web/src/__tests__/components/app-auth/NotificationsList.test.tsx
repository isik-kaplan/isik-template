import { NotificationsList, messageOf } from '@/components/app-auth/NotificationsList'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
{%- if cookiecutter.offline != "excluded" %}
const offline = vi.hoisted(() => ({ copy: null as unknown, letGo: vi.fn(async (_options?: object) => true) }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline }))
{%- endif %}

type Props = Parameters<typeof NotificationsList>[0]
type Item = Props['initialItems'][number]

const AT = '2001-01-02T03:04:05Z'

function item(fields: Partial<Item>): Item {
  return {
    id: 'n1',
    kind: 'token_created',
    variant: null,
    subject_label: null,
    subject_id: null,
    payload: { data: { name: 'CI' } },
    title: null,
    message: 'A personal access token named "CI" was created.',
    read_at: null,
    created_at: AT,
    actor: null,
    ...fields,
  } as Item
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function moment(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** The list with as many unread on every page as this one shows. */
function Listed({ initialItems, ...rest }: Pick<Props, 'initialItems'> & Partial<Props>) {
  const initialUnread = initialItems.filter((each) => !each.read_at).length
  return <NotificationsList initialItems={initialItems} initialUnread={initialUnread} {...rest} />
}

const t = ((key: string, values?: Record<string, string>) => (values?.name ? `${key}(${values.name})` : key)) as never

describe('messageOf', () => {
  it('says what the backend rendered for it', () => {
    expect(messageOf(item({}), t)).toBe('A personal access token named "CI" was created.')
  })

  it('says something changed when the backend had nothing to say', () => {
    expect(messageOf(item({ message: null }), t)).toBe('auth:notificationSomethingChanged')
  })
})

describe('NotificationsList', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('says when there is nothing, and always leads to the settings', () => {
    render(<Listed initialItems={[]} />)

    expect(screen.getByRole('region', { name: 'Inbox' })).toBeTruthy()
    expect(screen.getByText('Notices about your account, newest first.')).toBeTruthy()
    expect(screen.getByText('Nothing to tell you yet.')).toBeTruthy()
    expect(screen.queryByText('Mark all read')).toBeNull()
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/profile/notification-settings')
  })

  it('gives the way to the settings the look of the button beside it', () => {
    render(<Listed initialItems={[item({})]} />)

    const look = (name: string, role: string) => new Set(screen.getByRole(role, { name }).className.split(' '))
    expect(look('Settings', 'link')).toEqual(look('Mark all read', 'button'))
  })

  it('says a filter found nothing, rather than that there is nothing', () => {
    render(<Listed initialItems={[]} filtered />)

    expect(screen.getByText('Nothing here.')).toBeTruthy()
    expect(screen.queryByText('Nothing to tell you yet.')).toBeNull()
  })

  it('puts its filters above the rows and its page links below, each only when given', () => {
    const { container, rerender } = render(<Listed initialItems={[item({})]} />)
    const parts = () => Array.from(container.querySelector('section')!.children).map((part) => part.textContent)
    expect(parts()).toHaveLength(2)

    rerender(<Listed initialItems={[item({})]} filters={<p>filters</p>} paginator={<p>pages</p>} />)
    expect([parts()[1], parts()[3]]).toEqual(['filters', 'pages'])
    expect(parts()).toHaveLength(4)
  })

  it('offers marking them all read while any page has an unread one', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, item({ read_at: AT }))) as never
    render(<Listed initialItems={[item({})]} initialUnread={2} />)

    await userEvent.click(screen.getByText('Mark read'))
    expect(screen.queryByText('Mark read')).toBeNull()

    await userEvent.click(screen.getByText('Mark all read'))
    expect(screen.queryByText('Mark all read')).toBeNull()
  })

  it('holds each button down while its own request is on its way', async () => {
    let answer: (response: Response) => void = () => undefined
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))) as never
    render(<Listed initialItems={[item({ id: 'a' }), item({ id: 'b' })]} />)
    const [first, second] = screen.getAllByText('Mark read') as HTMLButtonElement[]

    await userEvent.click(first)
    expect(first.disabled).toBe(true)
    expect(second.disabled).toBe(false)
    expect((screen.getByText('Mark all read') as HTMLButtonElement).disabled).toBe(false)
    answer(jsonResponse(200, item({ id: 'a', read_at: AT })))
    await vi.waitFor(() => expect(screen.getAllByText('Mark read')).toHaveLength(1))

    await userEvent.click(screen.getByText('Mark all read'))
    expect((screen.getByText('Mark all read') as HTMLButtonElement).disabled).toBe(true)
    answer(jsonResponse(200, { marked: 1 }))
    await vi.waitFor(() => expect(screen.queryByText('Mark all read')).toBeNull())
  })

  it('shows each notification, who acted, and the unread ones bold with a way to mark them read', () => {
    render(
      <Listed
        initialItems={[
          item({ id: 'a', actor: 'self' }),
          item({
            id: 'b',
            kind: 'token_revoked',
            message: 'The personal access token named "CI" was revoked.',
            actor: 'staff',
            read_at: AT,
          }),
          item({ id: 'c', kind: 'signed_out_by_policy', message: 'Signed out.', actor: 'other', read_at: AT }),
          item({ id: 'd', kind: 'account_changed', message: null, actor: null, read_at: AT, payload: {} }),
        ]}
      />
    )

    const created = screen.getByText('A personal access token named "CI" was created.')
    expect(created.className).toContain('font-semibold')
    expect(screen.getByText(`${moment(AT)} · By you`)).toBeTruthy()
    expect(screen.getByText('The personal access token named "CI" was revoked.').className).not.toContain(
      'font-semibold'
    )
    expect(screen.getByText(`${moment(AT)} · By a staff member`)).toBeTruthy()
    expect(screen.getByText(`${moment(AT)} · By someone else`)).toBeTruthy()
    expect(screen.getByText(moment(AT))).toBeTruthy()
    expect(screen.getAllByText('Mark read')).toHaveLength(1)
    expect(screen.getByText('Mark all read')).toBeTruthy()
  })

  it('marks one read with the time the server gave', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, item({ read_at: AT })))
    globalThis.fetch = fetchMock as never
    const told = vi.fn()
    window.addEventListener('notifications-read', told)
    render(<Listed initialItems={[item({})]} />)

    await userEvent.click(screen.getByText('Mark read'))
    window.removeEventListener('notifications-read', told)

    // So a bell on the page counts again.
    expect(told).toHaveBeenCalledOnce()

    expect(screen.queryByText('Mark read')).toBeNull()
    expect(screen.queryByText('Mark all read')).toBeNull()
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(request.url).toContain('/v0/notifications/inbox/n1/read/')
  })

  it('marks one read now when the server gave no time', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, item({ read_at: null }))) as never
    render(<Listed initialItems={[item({})]} />)

    await userEvent.click(screen.getByText('Mark read'))

    expect(screen.queryByText('Mark read')).toBeNull()
  })

  it('says so when marking one read fails, and leaves it unread', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(500, {})) as never
    const told = vi.fn()
    window.addEventListener('notifications-read', told)
    render(<Listed initialItems={[item({})]} />)

    await userEvent.click(screen.getByText('Mark read'))
    window.removeEventListener('notifications-read', told)

    expect(told).not.toHaveBeenCalled()

    expect(toast.error).toHaveBeenCalledWith("Couldn't mark it read. Try again.")
    expect(screen.getByText('Mark read')).toBeTruthy()
  })

{%- if cookiecutter.offline != "excluded" %}
  it('marks one read on the device when nothing answers, to be sent later', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    const update = vi.fn(async (..._change: unknown[]) => ({}))
    offline.copy = { update }
    render(<Listed initialItems={[item({})]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark read' }))
    offline.copy = null

    expect(update).toHaveBeenCalledExactlyOnceWith('inbox', 'n1', { read_at: expect.any(String) })
    expect(toast.info).toHaveBeenCalledWith("Waiting: takes effect when you're online")
    expect(toast.error).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Mark read' })).toBeNull()
  })

  it('says so when nothing answers and the device keeps no copy', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    render(<Listed initialItems={[item({})]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark read' }))

    expect(toast.error).toHaveBeenCalledOnce()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Mark read' }).disabled).toBe(false)
  })

  it('leaves nothing on the device when the server did answer', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 }))
    const update = vi.fn()
    offline.copy = { update }
    render(<Listed initialItems={[item({})]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark read' }))
    offline.copy = null

    expect(update).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledOnce()
  })

{%- endif %}
  it('marks every unread one read at once, and only those', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { marked: 2 })) as never
    render(
      <Listed
        initialItems={[item({ id: 'a' }), item({ id: 'b' }), item({ id: 'c', kind: 'token_revoked', read_at: AT })]}
      />
    )

    await userEvent.click(screen.getByText('Mark all read'))

    expect(screen.queryByText('Mark read')).toBeNull()
    expect(screen.queryByText('Mark all read')).toBeNull()
  })

  it('says so when marking them all read fails', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(500, {})) as never
    render(<Listed initialItems={[item({})]} />)

    await userEvent.click(screen.getByText('Mark all read'))

    expect(toast.error).toHaveBeenCalledWith("Couldn't mark it read. Try again.")
    expect(screen.getByText('Mark all read')).toBeTruthy()
  })

  it.each([
    ['self', 'By you'],
    ['staff', 'By a staff member'],
    ['other', 'By someone else'],
  ])('says a notification %s acted on was by %s', (actor, words) => {
    render(<Listed initialItems={[item({ actor: actor as Item['actor'] })]} />)

    expect(screen.getByText(`${moment(AT)} · ${words}`)).toBeTruthy()
  })

  it('names nobody when nobody acted', () => {
    render(<Listed initialItems={[item({ actor: null })]} />)

    expect(screen.getByText(moment(AT))).toBeTruthy()
  })

  it('shows a read notification in plain text', () => {
    render(<Listed initialItems={[item({ read_at: AT })]} />)

    expect(screen.getByText('A personal access token named "CI" was created.').className).toBe('text-sm')
  })
})
