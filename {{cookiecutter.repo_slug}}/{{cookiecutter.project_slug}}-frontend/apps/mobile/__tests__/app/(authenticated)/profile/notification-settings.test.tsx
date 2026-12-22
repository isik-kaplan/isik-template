import NotificationSettings from '@/app/(authenticated)/profile/notification-settings'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockKinds = jest.fn()
const mockChoose = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    notificationKinds: () => mockKinds(),
    chooseNotifications: (...args: unknown[]) => mockChoose(...args),
  }),
}))

const open = (enabled = true) => ({ enabled, may_change: true, forced: false, forced_reason: '' })
const kind = (name: string, channels: Record<string, unknown>, more: Record<string, unknown> = {}) => ({
  kind: name,
  label: null,
  description: '',
  channels,
  ...more,
})

async function opened(kinds: unknown[] | undefined) {
  mockKinds.mockResolvedValue({ data: kinds })
  const view = await render(<NotificationSettings />)
  await waitFor(() => expect(mockKinds).toHaveBeenCalled())
  return view
}

describe('NotificationSettings', () => {
  beforeEach(() => jest.clearAllMocks())

  it('lists each kind by its label, or its name without one, with its description', async () => {
    await opened([
      kind('reply', { inbox: open() }, { label: 'Replies', description: 'When someone answers you.' }),
      kind('digest', { email: open() }),
    ])

    expect(screen.getByTestId('notification-settings-heading').props.children).toBe("What you're told")
    expect(screen.getByTestId('kind-label-reply').props.children).toBe('Replies')
    expect(screen.getByTestId('kind-description-reply').props.children).toBe('When someone answers you.')
    expect(screen.getByTestId('kind-label-digest').props.children).toBe('digest')
    expect(screen.queryByTestId('kind-description-digest')).toBeNull()
  })

  it("orders a kind's channels inbox, email, push, then any other by name, leaving out what nobody decides", async () => {
    await opened([
      kind('reply', {
        webhook: { enabled: true, may_change: false, forced: false, forced_reason: '' },
        sms: open(),
        push: open(),
        chat: open(),
        inbox: open(),
        email: open(),
      }),
    ])

    const rows = screen.getAllByTestId(/^kind-reply-\w+-row$/).map((row) => row.props.testID)
    expect(rows).toEqual([
      'kind-reply-inbox-row',
      'kind-reply-email-row',
      'kind-reply-push-row',
      'kind-reply-chat-row',
      'kind-reply-sms-row',
    ])
    expect(screen.getByText('In your inbox')).toBeTruthy()
    expect(screen.getByText('By email')).toBeTruthy()
    expect(screen.getByText('On your devices')).toBeTruthy()
    expect(screen.getByText('chat')).toBeTruthy()
  })

  it('leaves out a kind with nothing to decide, and says so when none is left', async () => {
    await opened([kind('security', { email: { enabled: true, may_change: false, forced: false, forced_reason: '' } })])

    expect(screen.queryByTestId('kind-security')).toBeNull()
    expect(screen.getByTestId('notification-settings-empty').props.children).toBe(
      'Security notices always reach you. There is nothing else to turn off.'
    )
  })

  it('says nothing is left when the kinds cannot be read', async () => {
    await opened(undefined)

    await waitFor(() => expect(screen.getByTestId('notification-settings-empty')).toBeTruthy())
  })

  it('says nothing before the kinds are read', async () => {
    mockKinds.mockReturnValue(new Promise(() => {}))
    await render(<NotificationSettings />)

    expect(screen.queryByTestId('notification-settings-empty')).toBeNull()
  })

  it('shows a channel staff decided as locked, saying why once however many channels they said it of', async () => {
    const forced = { enabled: true, may_change: false, forced: true, forced_reason: 'Required by policy' }
    await opened([
      kind('alert', { inbox: forced, email: forced, push: { ...forced, forced_reason: '' } }, { label: 'Alerts' }),
    ])

    expect(screen.getAllByTestId('kind-forced-alert').map((line) => line.props.children)).toEqual([
      'Decided for you by staff: Required by policy',
      'Decided for you by staff.',
    ])
    expect(screen.getByTestId('kind-alert-inbox').props.disabled).toBe(true)
    expect(screen.getByTestId('kind-alert-inbox').props.accessibilityLabel).toBe('Alerts: In your inbox')
  })

  it('turns a channel off or on as chosen, and shows it chosen once saved', async () => {
    await opened([kind('reply', { inbox: open(true), email: open(false) })])
    mockChoose.mockResolvedValue({ data: {} })

    await fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)
    await fireEvent(screen.getByTestId('kind-reply-email'), 'valueChange', true)

    expect(mockChoose.mock.calls).toEqual([
      ['reply', false, 'inbox'],
      ['reply', true, 'email'],
    ])
    expect(screen.getByTestId('kind-reply-inbox').props.value).toBe(false)
    expect(screen.getByTestId('kind-reply-email').props.value).toBe(true)
  })

  it('changes only the kind chosen', async () => {
    await opened([kind('reply', { inbox: open() }), kind('digest', { inbox: open() })])
    mockChoose.mockResolvedValue({ data: {} })

    await fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)

    expect(screen.getByTestId('kind-digest-inbox').props.value).toBe(true)
  })

  it('locks a channel while its choice is being saved', async () => {
    await opened([kind('reply', { inbox: open() })])
    mockChoose.mockReturnValue(new Promise(() => {}))

    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)

    await waitFor(() => expect(screen.getByTestId('kind-reply-inbox').props.disabled).toBe(true))
  })

  it('keeps the channel as it was, and says so, when the choice is not saved', async () => {
    await opened([kind('reply', { inbox: open() })])
    mockChoose.mockResolvedValue({ data: undefined })

    await fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)

    expect(screen.getByTestId('kind-reply-inbox').props.value).toBe(true)
    expect(screen.getByTestId('kind-reply-inbox').props.disabled).toBe(false)
    expect(screen.getByTestId('notification-settings-error').props.children).toBe("Couldn't save that. Try again.")
  })

  it('shows nothing it hears after the screen has gone', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockKinds.mockReturnValue(new Promise((settle) => (answer = settle)))
    const view = await render(<NotificationSettings />)
    await view.unmount()
    answer({ data: [kind('reply', { inbox: open() })] })
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('kind-reply')).toBeNull()
  })

  it('drops a choice answered after the screen has gone', async () => {
    const view = await opened([kind('reply', { inbox: open() })])
    let saved: (value: unknown) => void = () => undefined
    mockChoose.mockReturnValue(new Promise((settle) => (saved = settle)))
    // Not awaited: the choice stays out until the screen has gone.
    fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)
    await waitFor(() => expect(mockChoose).toHaveBeenCalled())
    await view.unmount()
    saved({ data: undefined })
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('notification-settings-error')).toBeNull()
  })

  it('styles the screen, the heading and each channel', async () => {
    await opened([kind('reply', { inbox: open() })])

    expect(screen.getByTestId('notification-settings').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('notification-settings-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('kind-reply-inbox-row').props.style).toEqual(look.row(LIGHT))
  })

  it("says nothing of staff on a kind whose channels are all the person's own", async () => {
    await opened([kind('reply', { inbox: open() })])

    expect(screen.queryByTestId('kind-forced-reply')).toBeNull()
  })

  it('clears the last error when choosing again', async () => {
    await opened([kind('reply', { inbox: open() })])
    mockChoose.mockResolvedValueOnce({ data: undefined })
    await fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)
    expect(screen.getByTestId('notification-settings-error')).toBeTruthy()

    mockChoose.mockReturnValue(new Promise(() => {}))
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent(screen.getByTestId('kind-reply-inbox'), 'valueChange', false)

    await waitFor(() => expect(screen.queryByTestId('notification-settings-error')).toBeNull())
  })

  it('spaces each kind', async () => {
    await opened([kind('reply', { inbox: open() })])

    expect(screen.getByTestId('kind-reply').props.style).toEqual({ gap: 4 })
  })
})
