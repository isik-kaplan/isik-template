import InvitationScreen from '@/app/auth/invitation/[token]'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockInvitationByToken = jest.fn()
const mockDeclineInvitation = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    invitationByToken: (...args: unknown[]) => mockInvitationByToken(...args),
    declineInvitation: (...args: unknown[]) => mockDeclineInvitation(...args),
  }),
}))
const mockCarryInvitation = jest.fn()
jest.mock('@/lib/invitation', () => ({ carryInvitation: (...args: unknown[]) => mockCarryInvitation(...args) }))
let mockAuthenticated: boolean | null = false
jest.mock('@/lib/useAuthenticated', () => ({ useAuthenticated: () => mockAuthenticated }))

const mockPush = jest.fn()
let mockToken = 'the-token'
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: { push: (...args: unknown[]) => mockPush(...args) },
    useLocalSearchParams: () => ({ token: mockToken }),
    Link: ({ children, testID }: { children: unknown; testID?: string }) => <Text testID={testID}>{children}</Text>,
    Redirect: ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>,
  }
})

const INVITATION = {
  kind: 'personal',
  invited_by: 'Ada',
  grants_is_staff: true,
  grants_is_superuser: false,
  grants_groups: ['Support'],
  grants_permissions: ['See everybody'],
  strict_to_email: true,
  email: 'new@example.test',
  expires_at: '2027-01-02T12:00:00Z',
}

async function opened(invitation: Record<string, unknown> | null = INVITATION) {
  mockInvitationByToken.mockResolvedValue({ data: invitation ?? undefined })
  const view = await render(<InvitationScreen />)
  await waitFor(() => expect(screen.queryByTestId('invitation-loading')).toBeNull())
  return view
}

describe('InvitationScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthenticated = false
    mockToken = 'the-token'
  })

  it('sends somebody signed in already home: an invitation is for somebody new', async () => {
    mockAuthenticated = true
    mockInvitationByToken.mockResolvedValue({ data: INVITATION })

    await render(<InvitationScreen />)

    expect(screen.getByText('/(authenticated)/home')).toBeTruthy()
  })

  it('says who invited them, as what, for which address and until when', async () => {
    await opened()

    expect(mockInvitationByToken).toHaveBeenCalledWith('the-token')
    expect(screen.getByTestId('invitation-heading').props.children).toBe('Ada invited you')
    expect(screen.getByTestId('invitation-gives').props.children).toBe(
      'You will arrive with:\n• Staff access\n• The group Support\n• See everybody'
    )
    expect(screen.getByTestId('invitation-address').props.children).toBe(
      'Sign up with new@example.test, the address it was sent to.'
    )
    expect(screen.getByTestId('invitation-until').props.children).toBe('It works until Jan 2, 2027.')
    expect(screen.getByText('Accept and sign up')).toBeTruthy()
    expect(screen.getByText('Decline')).toBeTruthy()
    expect(screen.getByText('Back to log in')).toBeTruthy()
  })

  it('reads the invitation afresh when the link changes under it', async () => {
    const view = await opened()
    mockToken = 'another-token'

    await view.rerender(<InvitationScreen />)

    await waitFor(() => expect(mockInvitationByToken).toHaveBeenLastCalledWith('another-token'))
  })

  it('names neither sender, rank, address nor deadline when the invitation carries none', async () => {
    await opened({
      ...INVITATION,
      kind: 'link',
      invited_by: null,
      grants_is_staff: false,
      grants_groups: [],
      grants_permissions: [],
      strict_to_email: false,
      expires_at: null,
    })

    expect(screen.getByTestId('invitation-heading').props.children).toBe("You're invited")
    expect(screen.queryByTestId('invitation-gives')).toBeNull()
    expect(screen.queryByTestId('invitation-address')).toBeNull()
    expect(screen.queryByTestId('invitation-until')).toBeNull()
    // A join link asked nobody, so there is nothing to decline.
    expect(screen.queryByTestId('invitation-decline')).toBeNull()
  })

  it('says a superuser joins as one, and names no address an invitation sent to one is not bound to', async () => {
    await opened({ ...INVITATION, grants_is_superuser: true, strict_to_email: false })

    expect(screen.getByTestId('invitation-gives').props.children).toBe(
      'You will arrive with:\n• Superuser access\n• The group Support\n• See everybody'
    )
    expect(screen.queryByTestId('invitation-address')).toBeNull()
  })

  it('says an expired, spent or unknown invitation is unavailable', async () => {
    await opened(null)

    expect(screen.getByTestId('invitation-heading').props.children).toBe('Invitation unavailable')
    expect(screen.getByTestId('invitation-gone-message').props.children).toBe(
      'This invitation is no longer open. Ask whoever sent it for a new one.'
    )
    expect(screen.queryByTestId('invitation-accept')).toBeNull()
  })

  it('shows only a way back while the invitation is being read', async () => {
    mockInvitationByToken.mockReturnValue(new Promise(() => undefined))
    await render(<InvitationScreen />)

    expect(screen.getByTestId('invitation-loading')).toBeTruthy()
    expect(screen.getByTestId('login-link')).toBeTruthy()
    expect(screen.queryByTestId('invitation-heading')).toBeNull()
  })

  it('carries the invitation into signup on accepting', async () => {
    await opened()

    await fireEvent.press(screen.getByTestId('invitation-accept'))

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/signup'))
    expect(mockCarryInvitation).toHaveBeenCalledWith('the-token')
  })

  it('says it was declined, and offers nothing more, once declining goes through', async () => {
    mockDeclineInvitation.mockResolvedValue({ response: new Response(null, { status: 204 }) })
    await opened()

    await fireEvent.press(screen.getByTestId('invitation-decline'))

    await waitFor(() =>
      expect(screen.getByTestId('invitation-declined').props.children).toBe('You declined the invitation.')
    )
    expect(mockDeclineInvitation).toHaveBeenCalledWith('the-token')
    expect(screen.queryByTestId('invitation-accept')).toBeNull()
    expect(screen.queryByTestId('invitation-decline')).toBeNull()
  })

  it('says the invitation is gone, and keeps both answers, when declining is refused', async () => {
    mockDeclineInvitation.mockResolvedValue({ response: new Response(null, { status: 404 }) })
    await opened()

    await fireEvent.press(screen.getByTestId('invitation-decline'))

    await waitFor(() =>
      expect(screen.getByTestId('invitation-error').props.children).toBe(
        'This invitation is no longer open. Ask whoever sent it for a new one.'
      )
    )
    expect(screen.getByTestId('invitation-accept').props.accessibilityState.disabled).toBe(false)
    expect(screen.getByTestId('invitation-decline')).toBeTruthy()
  })

  it('holds both answers while declining is on its way', async () => {
    mockDeclineInvitation.mockReturnValue(new Promise(() => undefined))
    await opened()

    // Not awaited: fireEvent's act() would wait on the pending answer.
    fireEvent.press(screen.getByTestId('invitation-decline'))

    await waitFor(() => expect(screen.getByTestId('invitation-accept').props.accessibilityState.disabled).toBe(true))
  })

  it('ignores an answer that comes after the screen has gone', async () => {
    let settle: (value: unknown) => void = () => undefined
    mockInvitationByToken.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    const view = await render(<InvitationScreen />)
    await view.unmount()

    settle({ data: INVITATION })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.queryByTestId('invitation-heading')).toBeNull()
  })

  it('ignores a decline answered after the screen has gone', async () => {
    let settle: (value: unknown) => void = () => undefined
    mockDeclineInvitation.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    const view = await opened()
    fireEvent.press(screen.getByTestId('invitation-decline'))
    await view.unmount()

    settle({ response: new Response(null, { status: 204 }) })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.queryByTestId('invitation-declined')).toBeNull()
  })
})
