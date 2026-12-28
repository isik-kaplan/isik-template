import { NotificationSettings } from '@/components/app-auth/NotificationSettings'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

type Kind = Parameters<typeof NotificationSettings>[0]['initialKinds'][number]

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

describe('NotificationSettings', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('says so when there is nothing to choose', () => {
    render(<NotificationSettings initialKinds={[]} />)

    expect(screen.getByRole('region', { name: "What you're told" })).toBeTruthy()
    expect(screen.getByText('Nothing to choose: every notice here always reaches you.')).toBeTruthy()
    expect(screen.queryByText('Security notices always reach you. These you can turn off.')).toBeNull()
  })

  it('says what may be turned off', () => {
    render(<NotificationSettings initialKinds={[ACCOUNT]} />)

    expect(screen.getByRole('region', { name: "What you're told" })).toBeTruthy()
    expect(screen.getByText('Security notices always reach you. These you can turn off.')).toBeTruthy()
    expect(screen.queryByText('Nothing to choose: every notice here always reaches you.')).toBeNull()
  })

  it('holds a box down while its own change is on its way', async () => {
    let answer: (response: Response) => void = () => undefined
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))) as never
    const channels = { inbox: state(), email: state() }
    render(<NotificationSettings initialKinds={[kind({ channels })]} />)

    const inbox = box('Changes to your account, in your inbox')
    await userEvent.click(inbox)
    expect(inbox.disabled).toBe(true)
    expect(box('Changes to your account, in your inbox', 'By email').disabled).toBe(false)
    answer(jsonResponse(201, { id: 's1', kind: 'account_changed', variant: null, enabled: false }))
    await vi.waitFor(() => expect(inbox.disabled).toBe(false))
  })

  it('shows each kind as what the person gets now', () => {
    render(
      <NotificationSettings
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
    render(<NotificationSettings initialKinds={[ACCOUNT]} />)

    await userEvent.click(box('Changes to your account, in your inbox'))

    expect(box('Changes to your account, in your inbox').checked).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(await request.json()).toEqual({ kind: 'account_changed', enabled: false, channel: 'inbox' })
  })

  it('says so when a choice could not be saved, and keeps the box as it was', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, {})) as never
    render(<NotificationSettings initialKinds={[ACCOUNT]} />)

    await userEvent.click(box('Changes to your account, in your inbox'))

    expect(toast.error).toHaveBeenCalledWith("Couldn't save that. Try again.")
    expect(box('Changes to your account, in your inbox').checked).toBe(true)
  })

  it('turns on only the kind chosen', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(201, { id: 's1', kind: 'account_changed', variant: null, enabled: true })
    ) as never
    render(
      <NotificationSettings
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
      <NotificationSettings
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
      <NotificationSettings
        initialKinds={[kind({ kind: 'token_created', label: 'New tokens' }, { may_change: false })]}
      />
    )

    expect(screen.queryByText('New tokens')).toBeNull()
    expect(screen.getByText('Nothing to choose: every notice here always reaches you.')).toBeTruthy()
  })

  it('names a kind by its name when the backend gave it no label', () => {
    render(<NotificationSettings initialKinds={[kind({ label: null })]} />)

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
    render(<NotificationSettings initialKinds={[kind({ channels })]} />)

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
    render(<NotificationSettings initialKinds={[both, inboxOnly]} />)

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
    render(<NotificationSettings initialKinds={[kind({ channels }), { ...REVIEWS, channels }]} />)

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
    render(<NotificationSettings initialKinds={[kind({ channels })]} />)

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
    render(<NotificationSettings initialKinds={[both, inboxOnly]} />)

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
