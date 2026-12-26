import AuthenticatedLayout from '@/app/(authenticated)/_layout'

import { render, screen{% if cookiecutter.legal_documents != "excluded" %}, within{% endif %} } from '@testing-library/react-native'

const mockUseAuthenticated = jest.fn()
jest.mock('@/lib/useAuthenticated', () => ({ useAuthenticated: () => mockUseAuthenticated() }))

{%- if cookiecutter.legal_documents != "excluded" %}
jest.mock('@/components', () => {
  const { View } = jest.requireActual('react-native')
  return { AgreementGate: ({ children }: { children: unknown }) => <View testID="agreement-gate">{children}</View> }
})
{%- endif %}

{%- if cookiecutter.offline != "excluded" %}
const mockUseKeepCopy = jest.fn()
jest.mock('@/lib/useKeepCopy', () => ({ useKeepCopy: (signedIn: unknown) => mockUseKeepCopy(signedIn) }))
{%- endif %}
const mockRegisterForPush = jest.fn()
const mockShowPushesWhileOpen = jest.fn()
jest.mock('@/lib/push', () => ({
  registerForPush: () => mockRegisterForPush(),
  showPushesWhileOpen: () => mockShowPushesWhileOpen(),
}))

const mockLastResponse = jest.fn()
jest.mock('expo-notifications', () => ({ useLastNotificationResponse: () => mockLastResponse() }))

const mockPush = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    Redirect: ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>,
    Slot: () => <Text testID="slot" />,
    router: { push: (...args: unknown[]) => mockPush(...args) },
  }
})

describe('AuthenticatedLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRegisterForPush.mockResolvedValue(undefined)
    mockLastResponse.mockReturnValue(null)
  })

  it('registers the phone for pushes, and shows them while open, once signed in', async () => {
    mockUseAuthenticated.mockReturnValue(true)
    await render(<AuthenticatedLayout />)
    expect(mockRegisterForPush).toHaveBeenCalledTimes(1)
    expect(mockShowPushesWhileOpen).toHaveBeenCalledTimes(1)
  })

  it.each([null, false])('registers nothing until signed in (%s)', async (authenticated) => {
    mockUseAuthenticated.mockReturnValue(authenticated)
    await render(<AuthenticatedLayout />)
    expect(mockRegisterForPush).not.toHaveBeenCalled()
    expect(mockShowPushesWhileOpen).not.toHaveBeenCalled()
  })

  it('goes on without pushes when the phone has no token to give', async () => {
    mockUseAuthenticated.mockReturnValue(true)
    mockRegisterForPush.mockRejectedValue(new Error('no token on a simulator'))
    await render(<AuthenticatedLayout />)
    expect(screen.getByTestId('slot')).toBeTruthy()
  })

  it('opens the notifications a tapped push is about', async () => {
    mockUseAuthenticated.mockReturnValue(true)
    mockLastResponse.mockReturnValue({ notification: {} })
    await render(<AuthenticatedLayout />)
    expect(mockPush).toHaveBeenCalledWith('/notifications')
  })

  it('registers once the check in flight says signed in', async () => {
    mockUseAuthenticated.mockReturnValue(null)
    const { rerender } = await render(<AuthenticatedLayout />)
    mockUseAuthenticated.mockReturnValue(true)
    await rerender(<AuthenticatedLayout />)
    expect(mockRegisterForPush).toHaveBeenCalledTimes(1)
  })

  it('opens the notifications for a push tapped while the app is open', async () => {
    mockUseAuthenticated.mockReturnValue(true)
    const { rerender } = await render(<AuthenticatedLayout />)
    mockLastResponse.mockReturnValue({ notification: {} })
    await rerender(<AuthenticatedLayout />)
    expect(mockPush).toHaveBeenCalledWith('/notifications')
  })

  it('opens nothing with no push tapped, or before signing in', async () => {
    mockUseAuthenticated.mockReturnValue(true)
    await render(<AuthenticatedLayout />)
    mockUseAuthenticated.mockReturnValue(false)
    mockLastResponse.mockReturnValue({ notification: {} })
    await render(<AuthenticatedLayout />)
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('shows a loading indicator while the auth check is in flight', async () => {
    mockUseAuthenticated.mockReturnValue(null)
    await render(<AuthenticatedLayout />)
    expect(screen.getByTestId('loading-indicator')).toBeTruthy()
    expect(screen.getByTestId('loading-container').props.style).toEqual({
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    })
  })

  it('redirects to login when not authenticated', async () => {
    mockUseAuthenticated.mockReturnValue(false)
    await render(<AuthenticatedLayout />)
    expect(screen.getByTestId('redirect').props.children).toBe('/login')
  })

  it('renders the nested route when authenticated{% if cookiecutter.legal_documents != "excluded" %}, behind the legal documents to agree to{% endif %}', async () => {
    mockUseAuthenticated.mockReturnValue(true)
    await render(<AuthenticatedLayout />)
{%- if cookiecutter.legal_documents != "excluded" %}
    expect(within(screen.getByTestId('agreement-gate')).getByTestId('slot')).toBeTruthy()
{%- else %}
    expect(screen.getByTestId('slot')).toBeTruthy()
{%- endif %}
  })
{%- if cookiecutter.offline != "excluded" %}

  it.each([null, false, true])('keeps the copy to work offline from while signed in (%s)', async (signedIn) => {
    mockUseAuthenticated.mockReturnValue(signedIn)
    await render(<AuthenticatedLayout />)
    expect(mockUseKeepCopy).toHaveBeenLastCalledWith(signedIn)
  })
{%- endif %}
})
