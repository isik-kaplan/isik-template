import ProfileConnections from '@/app/(authenticated)/profile/connections'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Platform } from 'react-native'

const LIGHT = themeOf('light')

const mockProviders = jest.fn()
const mockDisconnectProvider = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    providers: () => mockProviders(),
    disconnectProvider: (...args: unknown[]) => mockDisconnectProvider(...args),
    connectWithProviderToken: (...args: unknown[]) => mockConnect(...args),
  }),
}))

const mockConnect = jest.fn()
const mockGoogle = jest.fn()
const mockApple = jest.fn()
jest.mock('@/lib/nativeSignIn', () => ({
  signInWithGoogle: () => mockGoogle(),
  signInWithApple: () => mockApple(),
}))
const mockGoogleOn = jest.fn()
const mockAppleOn = jest.fn()
jest.mock('@/lib/socialProviders', () => ({
  googleSignInEnabled: () => mockGoogleOn(),
  appleSignInEnabled: () => mockAppleOn(),
}))

const GOOGLE = { provider: 'google', token: { id_token: 'g', client_id: 'web' } }
const APPLE = { provider: 'apple', token: { id_token: 'a' } }

const oneAccount = [{ id: 1, provider: { id: 'google', name: 'Google' }, uid: 'uid-1', display: { name: 'jane' } }]

describe('ProfileConnections', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGoogleOn.mockReturnValue(true)
    mockAppleOn.mockReturnValue(true)
  })

  it('shows an empty message when there are no connected accounts', async () => {
    mockProviders.mockResolvedValue({ data: { data: [] } })
    await render(<ProfileConnections />)
    await waitFor(() => expect(screen.getByTestId('profile-connections-empty')).toBeTruthy())
    expect(screen.getByTestId('profile-connections-empty').props.children).toBe('No connected accounts yet.')
    expect(screen.getByTestId('profile-connections-heading').props.children).toBe('Connected accounts')
  })

  it('defaults to an empty list when the session carries none', async () => {
    mockProviders.mockResolvedValue({ data: undefined })
    await render(<ProfileConnections />)
    await waitFor(() => expect(screen.getByTestId('profile-connections-empty')).toBeTruthy())
  })

  it('lists every connected account', async () => {
    mockProviders.mockResolvedValue({ data: { data: oneAccount } })
    await render(<ProfileConnections />)
    await waitFor(() => expect(screen.getByTestId('connection-row-1')).toBeTruthy())
    expect(screen.getByTestId('connection-label-1').props.children).toBe('Google')
    expect(screen.queryByTestId('profile-connections-empty')).toBeNull()
  })

  it('does not update state after unmount', async () => {
    let resolveProviders: (value: unknown) => void = () => undefined
    mockProviders.mockReturnValue(new Promise((resolve) => (resolveProviders = resolve)))
    const { unmount } = await render(<ProfileConnections />)
    await unmount()
    resolveProviders({ data: { data: oneAccount } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByTestId('connection-label-1')).toBeNull()
  })

  it('disconnects a connected account', async () => {
    mockProviders.mockResolvedValue({ data: { data: oneAccount } })
    mockDisconnectProvider.mockResolvedValue({ data: { data: [] } })
    await render(<ProfileConnections />)
    await waitFor(() => expect(screen.getByTestId('disconnect-1')).toBeTruthy())
    expect(screen.getByText('Disconnect')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('disconnect-1'))
    expect(mockDisconnectProvider).toHaveBeenCalledWith('google', 'uid-1')
    await waitFor(() => expect(screen.getByTestId('profile-connections-empty')).toBeTruthy())
  })

  it('leaves the list untouched when disconnecting fails', async () => {
    mockProviders.mockResolvedValue({ data: { data: oneAccount } })
    mockDisconnectProvider.mockResolvedValue({ data: undefined, error: {} })
    await render(<ProfileConnections />)
    await waitFor(() => expect(screen.getByTestId('disconnect-1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('disconnect-1'))
    expect(screen.getByTestId('connection-label-1')).toBeTruthy()
  })

  it('styles the screen and heading', async () => {
    mockProviders.mockResolvedValue({ data: { data: [] } })
    await render(<ProfileConnections />)
    expect(screen.getByTestId('profile-connections').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('profile-connections-heading').props.style).toEqual(look.heading(LIGHT))
  })

  describe('connecting another account', () => {
    beforeEach(() => mockProviders.mockResolvedValue({ data: { data: [] } }))

    it('offers each provider this build has, and Apple on iOS alone', async () => {
      const view = await render(<ProfileConnections />)
      expect(screen.getByTestId('connect-google')).toBeTruthy()
      expect(screen.getByText('Connect Google')).toBeTruthy()
      expect(screen.getByText('Connect Apple')).toBeTruthy()
      await view.unmount()

      const os = Platform.OS
      Platform.OS = 'android'
      try {
        await render(<ProfileConnections />)
        expect(screen.getByTestId('connect-google')).toBeTruthy()
        expect(screen.queryByTestId('connect-apple')).toBeNull()
      } finally {
        Platform.OS = os
      }
    })

    it('offers none the build has not', async () => {
      mockGoogleOn.mockReturnValue(false)
      mockAppleOn.mockReturnValue(false)
      await render(<ProfileConnections />)
      expect(screen.queryByTestId('connect-google')).toBeNull()
      expect(screen.queryByTestId('connect-apple')).toBeNull()
    })

    it.each([
      ['connect-google', mockGoogle, GOOGLE],
      ['connect-apple', mockApple, APPLE],
    ])('%s connects the account the picker gives, then lists it', async (button, picker, token) => {
      picker.mockResolvedValue(token)
      mockConnect.mockResolvedValue({ data: { status: 200 }, error: undefined, response: new Response() })
      await render(<ProfileConnections />)
      mockProviders.mockResolvedValue({ data: { data: oneAccount } })

      await fireEvent.press(screen.getByTestId(button))

      expect(mockConnect).toHaveBeenCalledWith(token.provider, token.token)
      await waitFor(() => expect(screen.getByTestId('connection-label-1')).toBeTruthy())
      expect(screen.queryByTestId('profile-connections-error')).toBeNull()
    })

    it('does nothing when the picker is cancelled', async () => {
      mockGoogle.mockResolvedValue(null)
      await render(<ProfileConnections />)
      await fireEvent.press(screen.getByTestId('connect-google'))
      expect(mockConnect).not.toHaveBeenCalled()
      expect(screen.queryByTestId('profile-connections-error')).toBeNull()
      expect(screen.getByTestId('connect-google').props.accessibilityState.disabled).toBe(false)
    })

    it('says nothing to a stale sign-in: the fetch underneath sends it to prove it is them', async () => {
      mockGoogle.mockResolvedValue(GOOGLE)
      mockConnect.mockResolvedValue({
        data: undefined,
        error: { status: 401, data: { flows: [{ id: 'reauthenticate' }] } },
        response: new Response(null, { status: 401 }),
      })
      await render(<ProfileConnections />)
      await fireEvent.press(screen.getByTestId('connect-google'))
      expect(mockConnect).toHaveBeenCalled()
      expect(screen.queryByTestId('profile-connections-error')).toBeNull()
      expect(mockProviders).toHaveBeenCalledTimes(1)
    })

    it.each([
      [
        "allauth's words",
        {
          data: undefined,
          error: { status: 400, errors: [{ message: 'Already elsewhere.' }] },
          response: new Response(),
        },
        'Already elsewhere.',
      ],
      [
        'its own words',
        { data: undefined, error: { status: 400, errors: [] }, response: new Response() },
        'Could not connect the account - please try again.',
      ],
      [
        'how long to wait',
        {
          data: undefined,
          error: undefined,
          response: new Response(null, { status: 429, headers: { 'Retry-After': '30' } }),
        },
        'Too many requests. Try again in 30 seconds.',
      ],
    ])('says why it could not, in %s', async (_, answer, said) => {
      mockGoogle.mockResolvedValue(GOOGLE)
      mockConnect.mockResolvedValue(answer)
      await render(<ProfileConnections />)
      await fireEvent.press(screen.getByTestId('connect-google'))
      expect(screen.getByTestId('profile-connections-error').props.children).toBe(said)
    })

    it('says it could not when the picker fails, and clears that on the next try', async () => {
      mockApple.mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce(null)
      await render(<ProfileConnections />)
      await fireEvent.press(screen.getByTestId('connect-apple'))
      expect(screen.getByTestId('profile-connections-error').props.children).toBe(
        'Could not connect the account - please try again.'
      )
      await fireEvent.press(screen.getByTestId('connect-apple'))
      expect(screen.queryByTestId('profile-connections-error')).toBeNull()
    })

    it('holds both buttons while one is out', async () => {
      mockGoogle.mockReturnValue(new Promise(() => {}))
      await render(<ProfileConnections />)
      // Not awaited: fireEvent's act() would wait on the never-resolving picker.
      fireEvent.press(screen.getByTestId('connect-google'))
      await waitFor(() => expect(screen.getByTestId('connect-apple').props.accessibilityState.disabled).toBe(true))
      expect(screen.getByTestId('connect-google').props.accessibilityState.disabled).toBe(true)
    })

    it.each([
      [
        'an answer',
        () => mockConnect.mockResolvedValue({ data: { status: 200 } }),
        () => mockGoogle.mockResolvedValue(GOOGLE),
      ],
      ['a failed picker', () => undefined, () => mockGoogle.mockRejectedValue(new Error('no'))],
    ])('heeds nothing it hears after the screen has gone: %s', async (_, answering, picking) => {
      answering()
      let settle: () => void = () => undefined
      const gone = new Promise<void>((resolve) => (settle = resolve))
      picking()
      const picked = mockGoogle.getMockImplementation()
      mockGoogle.mockImplementation(async () => {
        await gone
        return picked?.()
      })
      const view = await render(<ProfileConnections />)
      // Not awaited: the picker answers only once the screen has gone.
      fireEvent.press(screen.getByTestId('connect-google'))
      await waitFor(() => expect(mockGoogle).toHaveBeenCalled())
      await view.unmount()
      settle()
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(mockProviders).toHaveBeenCalledTimes(1)
    })
  })
})
