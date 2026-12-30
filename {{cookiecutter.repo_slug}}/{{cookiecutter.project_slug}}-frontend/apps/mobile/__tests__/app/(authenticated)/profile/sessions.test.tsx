import ProfileSessions from '@/app/(authenticated)/profile/sessions'
import { asked, sayingYes } from '@/jest/sayingYes'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockSessions = jest.fn()
const mockEndSessions = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({ sessions: () => mockSessions(), endSessions: (...args: unknown[]) => mockEndSessions(...args) }),
}))
{%- if cookiecutter.impersonation != "excluded" %}
const mockSupport = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ supportSessions: () => mockSupport() }) }))
{%- endif %}

const twoSessions = [
  { id: 1, ip: '1.1.1.1', is_current: true, user_agent: 'ua-1', created_at: 0 },
  { id: 2, ip: '2.2.2.2', is_current: false, user_agent: 'ua-2', created_at: 0 },
]

describe('ProfileSessions', () => {
  beforeEach(() => {
    sayingYes()
    jest.clearAllMocks()
{%- if cookiecutter.impersonation != "excluded" %}
    mockSupport.mockResolvedValue({ data: [] })
{%- endif %}
  })

  it('lists every session, marking the current device', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('session-row-1')).toBeTruthy())
    expect(screen.getByTestId('session-label-1').props.children.join('')).toBe('ua-1 (this device)')
    expect(screen.getByTestId('session-label-2').props.children.join('')).toBe('ua-2')
    expect(screen.getByTestId('profile-sessions-heading').props.children).toBe('Active sessions')
  })

  it('starts with no session rows before the session list loads', async () => {
    mockSessions.mockReturnValue(new Promise(() => undefined))
    await render(<ProfileSessions />)
    expect(screen.queryByTestId(/session-row-/)).toBeNull()
  })

  it('defaults to an empty list when the session carries none', async () => {
    mockSessions.mockResolvedValue({ data: undefined })
    await render(<ProfileSessions />)
    await waitFor(() => expect(mockSessions).toHaveBeenCalled())
    expect(screen.queryByTestId(/session-label-/)).toBeNull()
  })

  it('does not update state after unmount', async () => {
    let resolveSessions: (value: unknown) => void = () => undefined
    mockSessions.mockReturnValue(new Promise((resolve) => (resolveSessions = resolve)))
    const { unmount } = await render(<ProfileSessions />)
    await unmount()
    resolveSessions({ data: { data: twoSessions } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByTestId('session-label-1')).toBeNull()
  })

  it('does not offer to revoke the current session', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('session-label-1')).toBeTruthy())
    expect(screen.queryByTestId('revoke-session-1')).toBeNull()
  })

  it('revokes a single other session', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    mockEndSessions.mockResolvedValue({ data: { data: [twoSessions[0]] } })
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('revoke-session-2')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('revoke-session-2'))
    expect(asked()).toEqual(['Sign out of ua-2?', 'Whoever uses it has to sign in again.', 'Revoke'])
    expect(mockEndSessions).toHaveBeenCalledWith([2])
    await waitFor(() => expect(screen.queryByTestId('session-label-2')).toBeNull())
  })

  it('leaves the list untouched when ending a session fails', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    mockEndSessions.mockResolvedValue({ data: undefined, error: {} })
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('revoke-session-2')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('revoke-session-2'))
    expect(screen.getByTestId('session-label-2')).toBeTruthy()
  })

  it('shows a "Revoking…" label while a session is being ended', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    let resolveEnd: (value: unknown) => void = () => undefined
    mockEndSessions.mockReturnValue(new Promise((resolve) => (resolveEnd = resolve)))
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('revoke-session-2')).toBeTruthy())
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('revoke-session-2'))
    await waitFor(() => expect(screen.getByText('Revoking…')).toBeTruthy())
    resolveEnd({ data: { data: twoSessions } })
    await waitFor(() => expect(screen.getByText('Revoke')).toBeTruthy())
  })

  it('offers to revoke every other session at once when there is more than one', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    mockEndSessions.mockResolvedValue({ data: { data: [twoSessions[0]] } })
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('revoke-other-sessions')).toBeTruthy())
    expect(screen.getByTestId('revoke-other-sessions-label').props.children).toBe('Log out other sessions')
    await fireEvent.press(screen.getByTestId('revoke-other-sessions'))
    expect(asked()).toEqual([
      'Sign out of every other device?',
      'Whoever uses one has to sign in again. This device stays signed in.',
      'Log out other sessions',
    ])
    expect(mockEndSessions).toHaveBeenCalledWith([2])
  })

  it('disables "revoke others" while any revoke is in flight', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    mockEndSessions.mockReturnValue(new Promise(() => undefined))
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('revoke-other-sessions')).toBeTruthy())
    expect(screen.getByTestId('revoke-other-sessions').props.accessibilityState.disabled).toBe(false)
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('revoke-session-2'))
    await waitFor(() =>
      expect(screen.getByTestId('revoke-other-sessions').props.accessibilityState.disabled).toBe(true)
    )
  })

  it('hides the "revoke others" button when there are no other sessions', async () => {
    mockSessions.mockResolvedValue({ data: { data: [twoSessions[0]] } })
    await render(<ProfileSessions />)
    await waitFor(() => expect(screen.getByTestId('session-label-1')).toBeTruthy())
    expect(screen.queryByTestId('revoke-other-sessions')).toBeNull()
  })

  it('styles the screen, the heading and each session', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    await render(<ProfileSessions />)
    expect(screen.getByTestId('profile-sessions').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('profile-sessions-heading').props.style).toEqual(look.heading(LIGHT))
    await waitFor(() => expect(screen.getByTestId('session-details-1').props.style).toEqual({ flex: 1, gap: 2 }))
  })

  it('names each device from its browser, or as unknown without one, with its address and since when', async () => {
    mockSessions.mockResolvedValue({
      data: {
        data: [
          {
            id: 3,
            ip: '3.3.3.3',
            is_current: false,
            user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/605',
            created_at: 1798848000,
          },
          { id: 4, ip: '4.4.4.4', is_current: false, user_agent: '  ', created_at: 1798848000 },
        ],
      },
    })
    await render(<ProfileSessions />)

    await waitFor(() => expect(screen.getByTestId('session-label-3').props.children.join('')).toBe('Safari on iOS'))
    expect(screen.getByTestId('session-label-4').props.children.join('')).toBe('Unknown device')
    // In the phone's own time zone, as the screen shows it.
    const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(1798848000 * 1000))
    expect(screen.getByTestId('session-meta-3').props.children).toBe(`3.3.3.3 · since ${day}`)
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('marks the sessions support is signed in as them in, and lists every time support signed in', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    mockSupport.mockResolvedValue({
      data: [
        { id: 's1', impersonator_label: 'Ada', session: 2, created_at: '2027-01-02T10:00:00Z', ended_at: null },
        {
          id: 's2',
          impersonator_label: 'Grace',
          session: null,
          created_at: '2027-01-01T10:00:00Z',
          ended_at: '2027-01-01T11:00:00Z',
        },
      ],
    })
    await render(<ProfileSessions />)

    await waitFor(() => expect(screen.getByTestId('session-support-2').props.children).toBe('Support session by Ada'))
    expect(screen.queryByTestId('session-support-1')).toBeNull()
    expect(screen.getByTestId('support-sessions-heading').props.children).toBe('Support sessions')
    expect(
      screen.getByText(
        'Each time somebody from support signed in as you. Everything they changed is in your activity log under their name.'
      )
    ).toBeTruthy()
    expect(screen.getByTestId('support-session-s1')).toBeTruthy()
    // In the phone's own time zone, as the screen shows it.
    const when = (iso: string) =>
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
    expect(screen.getByTestId('support-session-s1-when').props.children).toBe(
      `Since ${when('2027-01-02T10:00:00Z')}, going on now`
    )
    expect(screen.getByTestId('support-session-s2-when').props.children).toBe(
      `${when('2027-01-01T10:00:00Z')} to ${when('2027-01-01T11:00:00Z')}`
    )
  })

  it('lists no support sessions when there are none, or they cannot be read', async () => {
    mockSessions.mockResolvedValue({ data: { data: twoSessions } })
    mockSupport.mockResolvedValue({ data: undefined })
    await render(<ProfileSessions />)

    await waitFor(() => expect(screen.getByTestId('session-row-1')).toBeTruthy())
    expect(screen.queryByTestId('support-sessions-heading')).toBeNull()
  })

  it('shows no support sessions it hears of after the screen has gone', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockSessions.mockResolvedValue({ data: { data: [] } })
    mockSupport.mockReturnValue(new Promise((settle) => (answer = settle)))
    const view = await render(<ProfileSessions />)
    await view.unmount()
    answer({
      data: [
        { id: 's1', impersonator_label: 'Ada', session: null, created_at: '2027-01-02T10:00:00Z', ended_at: null },
      ],
    })
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('support-session-s1')).toBeNull()
  })
{%- endif %}
})
