import { NotificationsList, messageOf } from '@/components/app-auth/NotificationsList'

import { render, screen, within } from '@testing-library/react'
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

type Kind = Props['initialKinds'][number]

type State = Kind['channels'][string]

function state(fields: Partial<State> = {}): State {
  return {
    policy: 'default_on',
    may_change: true,
    enabled: true,
    enabled_variants: {},
    forced: false,
    forced_enabled: null,
    forced_variants: [],
    forced_reason: null,
    ...fields,
  }
}

// Sent to the inbox, which the person chooses on, and never by webhook, which nobody does.
function kind(fields: Partial<Kind> = {}, inbox: Partial<State> = {}): Kind {
  return {
    kind: 'account_changed',
    label: 'Changes to your account, in your inbox',
    description: null,
    variants: [],
    in_audience: null,
    channels: { inbox: state(inbox), webhook: state({ policy: 'never', may_change: false, enabled: false }) },
    ...fields,
  }
}

const ACCOUNT = kind()
const REVIEWS = kind({ kind: 'application_reviewed', label: 'Your applications being approved or withdrawn' })

/** One kind's checkbox on one channel. */
function box(kindLabel: string, channel = 'In your inbox') {
  return within(screen.getByRole('group', { name: kindLabel })).getByLabelText(channel) as HTMLInputElement
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function moment(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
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

  it('says when there is nothing, and offers no settings when nothing can be turned off', () => {
    render(<NotificationsList initialItems={[]} initialKinds={[]} />)

    expect(screen.getByText('Nothing to tell you yet.')).toBeTruthy()
    expect(screen.queryByText('Mark all read')).toBeNull()
    expect(screen.queryByText("What you're told")).toBeNull()
  })

  it('shows each notification, who acted, and the unread ones bold with a way to mark them read', () => {
    render(
      <NotificationsList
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
        initialKinds={[]}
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
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)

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
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)

    await userEvent.click(screen.getByText('Mark read'))

    expect(screen.queryByText('Mark read')).toBeNull()
  })

  it('says so when marking one read fails, and leaves it unread', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(500, {})) as never
    const told = vi.fn()
    window.addEventListener('notifications-read', told)
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)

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
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)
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
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark read' }))

    expect(toast.error).toHaveBeenCalledOnce()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Mark read' }).disabled).toBe(false)
  })

  it('leaves nothing on the device when the server did answer', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 }))
    const update = vi.fn()
    offline.copy = { update }
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark read' }))
    offline.copy = null

    expect(update).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledOnce()
  })

{%- endif %}
  it('marks every unread one read at once, and only those', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { marked: 2 })) as never
    render(
      <NotificationsList
        initialItems={[item({ id: 'a' }), item({ id: 'b' }), item({ id: 'c', kind: 'token_revoked', read_at: AT })]}
        initialKinds={[]}
      />
    )

    await userEvent.click(screen.getByText('Mark all read'))

    expect(screen.queryByText('Mark read')).toBeNull()
    expect(screen.queryByText('Mark all read')).toBeNull()
  })

  it('says so when marking them all read fails', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(500, {})) as never
    render(<NotificationsList initialItems={[item({})]} initialKinds={[]} />)

    await userEvent.click(screen.getByText('Mark all read'))

    expect(toast.error).toHaveBeenCalledWith("Couldn't mark it read. Try again.")
    expect(screen.getByText('Mark all read')).toBeTruthy()
  })

  it('shows each kind as what the person gets now', () => {
    render(
      <NotificationsList
        initialItems={[]}
        initialKinds={[ACCOUNT, kind({ kind: REVIEWS.kind, label: REVIEWS.label }, { enabled: false })]}
      />
    )

    expect(box('Changes to your account, in your inbox').checked).toBe(true)
    expect(box('Your applications being approved or withdrawn').checked).toBe(false)
  })

  it('turns a kind off, keeping the choice the server answered with', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { id: 's1', kind: 'account_changed', variant: null, enabled: false })
    )
    globalThis.fetch = fetchMock as never
    render(<NotificationsList initialItems={[]} initialKinds={[ACCOUNT]} />)

    await userEvent.click(box('Changes to your account, in your inbox'))

    expect(box('Changes to your account, in your inbox').checked).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(await request.json()).toEqual({ kind: 'account_changed', enabled: false, channel: 'inbox' })
  })

  it('says so when a choice could not be saved, and keeps the box as it was', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, {})) as never
    render(<NotificationsList initialItems={[]} initialKinds={[ACCOUNT]} />)

    await userEvent.click(box('Changes to your account, in your inbox'))

    expect(toast.error).toHaveBeenCalledWith("Couldn't save that. Try again.")
    expect(box('Changes to your account, in your inbox').checked).toBe(true)
  })

  it('names the inbox and, when something may be turned off, what is chosen there', () => {
    render(<NotificationsList initialItems={[]} initialKinds={[ACCOUNT]} />)

    expect(screen.getByRole('region', { name: 'Inbox' })).toBeTruthy()
    expect(screen.getByText("What you're told")).toBeTruthy()
    expect(screen.getByText('Security notices always reach you. These you can turn off.')).toBeTruthy()
  })

  it.each([
    ['self', 'By you'],
    ['staff', 'By a staff member'],
    ['other', 'By someone else'],
  ])('says a notification %s acted on was by %s', (actor, words) => {
    render(<NotificationsList initialItems={[item({ actor: actor as Item['actor'] })]} initialKinds={[]} />)

    expect(screen.getByText(`${moment(AT)} · ${words}`)).toBeTruthy()
  })

  it('names nobody when nobody acted', () => {
    render(<NotificationsList initialItems={[item({ actor: null })]} initialKinds={[]} />)

    expect(screen.getByText(moment(AT))).toBeTruthy()
  })

  it('shows a read notification in plain text', () => {
    render(<NotificationsList initialItems={[item({ read_at: AT })]} initialKinds={[]} />)

    expect(screen.getByText('A personal access token named "CI" was created.').className).toBe('text-sm')
  })

  it('holds each button down while its own request is on its way', async () => {
    let answer: (response: Response) => void = () => undefined
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))) as never
    render(<NotificationsList initialItems={[item({ id: 'a' }), item({ id: 'b' })]} initialKinds={[ACCOUNT]} />)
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

    const inbox = box('Changes to your account, in your inbox')
    await userEvent.click(inbox)
    expect(inbox.disabled).toBe(true)
    answer(jsonResponse(201, { id: 's1', kind: 'account_changed', variant: null, enabled: false }))
    await vi.waitFor(() => expect(inbox.disabled).toBe(false))
  })

  it('turns on only the kind chosen', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(201, { id: 's1', kind: 'account_changed', variant: null, enabled: true })
    ) as never
    render(
      <NotificationsList
        initialItems={[]}
        initialKinds={[
          kind({}, { enabled: false }),
          kind({ kind: REVIEWS.kind, label: REVIEWS.label }, { enabled: false }),
        ]}
      />
    )

    await userEvent.click(box('Changes to your account, in your inbox'))

    expect(box('Changes to your account, in your inbox').checked).toBe(true)
    expect(box('Your applications being approved or withdrawn').checked).toBe(false)
  })

  it('shows a kind staff decided as it is now, locked, with the reason when it may be read', () => {
    render(
      <NotificationsList
        initialItems={[]}
        initialKinds={[
          kind(
            {},
            {
              may_change: false,
              forced: true,
              enabled: false,
              forced_enabled: false,
              forced_reason: 'Paused during the investigation.',
            }
          ),
          kind(
            { kind: 'application_reviewed', label: null },
            { may_change: false, forced: true, forced_enabled: true }
          ),
        ]}
      />
    )

    const paused = box('Changes to your account, in your inbox')
    expect(paused.disabled).toBe(true)
    expect(paused.checked).toBe(false)
    expect(box('application_reviewed').checked).toBe(true)
    expect(screen.getByText('Decided for you by staff: Paused during the investigation.')).toBeTruthy()
    expect(screen.getByText('Decided for you by staff.')).toBeTruthy()
  })

  it('leaves out a kind nobody may change and staff did not decide', () => {
    render(
      <NotificationsList
        initialItems={[]}
        initialKinds={[kind({ kind: 'token_created', label: 'New tokens' }, { may_change: false })]}
      />
    )

    expect(screen.queryByText('New tokens')).toBeNull()
    expect(screen.queryByText("What you're told")).toBeNull()
  })

  it('names a kind by its name when the backend gave it no label', () => {
    render(<NotificationsList initialItems={[]} initialKinds={[kind({ label: null })]} />)

    expect(box('account_changed')).toBeTruthy()
  })

  it('offers each channel the person chooses on, in the order they read, and never the webhook', () => {
    const channels = {
      push: state(),
      webhook: state({ policy: 'mandatory', may_change: false }),
      telex: state(),
      fax: state(),
      email: state({ enabled: false }),
      inbox: state(),
    }
    render(<NotificationsList initialItems={[]} initialKinds={[kind({ channels })]} />)

    const group = within(screen.getByRole('group', { name: 'Changes to your account, in your inbox' }))
    expect(group.getAllByRole('checkbox').map((each) => each.parentElement?.textContent)).toEqual([
      'In your inbox',
      'By email',
      'On your devices',
      'fax',
      'telex',
    ])
    expect(box('Changes to your account, in your inbox', 'By email').checked).toBe(false)
  })

  it('marks a channel one kind lacks with a dash under the column another kind offers', () => {
    const both = kind({ kind: 'both', label: 'Both', channels: { inbox: state(), email: state() } })
    const inboxOnly = kind({
      kind: 'inbox_only',
      label: 'Inbox only',
      description: 'Only ever in the inbox.',
      channels: { inbox: state() },
    })
    render(<NotificationsList initialItems={[]} initialKinds={[both, inboxOnly]} />)

    const row = screen.getByRole('group', { name: 'Inbox only' })
    expect(within(row).getAllByRole('checkbox')).toHaveLength(1)
    const hidden = Array.from(row.querySelectorAll('span[aria-hidden="true"]')).map((span) => span.textContent)
    expect(hidden).toContain('\u2013')
    expect(within(row).getByText('Only ever in the inbox.')).toBeTruthy()
  })

  it('changes one channel of one kind, and leaves the rest as they were', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, { id: 's1', kind: 'account_changed', channel: 'email' }))
    globalThis.fetch = fetchMock as never
    const channels = { inbox: state(), email: state() }
    render(<NotificationsList initialItems={[]} initialKinds={[kind({ channels }), { ...REVIEWS, channels }]} />)

    await userEvent.click(box('Changes to your account, in your inbox', 'By email'))

    expect(box('Changes to your account, in your inbox', 'By email').checked).toBe(false)
    expect(box('Changes to your account, in your inbox').checked).toBe(true)
    expect(box('Your applications being approved or withdrawn', 'By email').checked).toBe(true)
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(await request.json()).toEqual({ kind: 'account_changed', enabled: false, channel: 'email' })
  })

  it('says what staff decided once, however many channels they decided it on, and nothing of the rest', () => {
    const forced = state({ may_change: false, forced: true, forced_reason: 'Paused.' })
    const channels = { inbox: forced, email: forced, push: state() }
    render(<NotificationsList initialItems={[]} initialKinds={[kind({ channels })]} />)

    expect(screen.getAllByText('Decided for you by staff: Paused.')).toHaveLength(1)
    expect(screen.queryByText('Decided for you by staff.')).toBeNull()
    expect(box('Changes to your account, in your inbox', 'By email').disabled).toBe(true)
    expect(box('Changes to your account, in your inbox', 'On your devices').disabled).toBe(false)
  })

  it('lays its kinds out under a header naming each channel, each kind by its label and what it is for', () => {
    const both = kind({ kind: 'both', label: 'Both', channels: { inbox: state(), email: state() } })
    const inboxOnly = kind({
      kind: 'inbox_only',
      label: 'Inbox only',
      description: 'Only ever in the inbox.',
      channels: { inbox: state() },
    })
    render(<NotificationsList initialItems={[]} initialKinds={[both, inboxOnly]} />)

    expect(screen.getByText('Notices about your account, newest first.')).toBeTruthy()
    const row = screen.getByRole('group', { name: 'Both' })
    const header = row.parentElement!.previousElementSibling as HTMLElement
    expect(Array.from(header.children).map((cell) => cell.textContent)).toEqual(['', 'In your inbox', 'By email'])
    for (const each of [header, row]) {
      expect(each.style.gridTemplateColumns).toBe('minmax(0, 1fr) repeat(2, 5.5rem)')
    }
    const name = row.querySelector('div')!
    expect(Array.from(name.children).map((part) => part.textContent)).toEqual(['Both'])
    const described = screen.getByText('Only ever in the inbox.')
    expect([described.tagName, described.className]).toEqual(['SPAN', 'text-sm text-muted-foreground'])
  })
})
