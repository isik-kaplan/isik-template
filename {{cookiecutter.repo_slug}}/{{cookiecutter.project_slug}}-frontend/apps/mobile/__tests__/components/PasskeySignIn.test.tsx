import { PasskeySignIn } from '@/components/PasskeySignIn'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockConfig = jest.fn()
const mockOptions = jest.fn()
const mockLogin = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    config: () => mockConfig(),
    passkeyLoginOptions: () => mockOptions(),
    loginWithPasskey: (credential: unknown) => mockLogin(credential),
  }),
}))
const mockSupported = jest.fn()
const mockGetPasskey = jest.fn()
jest.mock('@/lib/passkeys', () => ({
  passkeysSupported: () => mockSupported(),
  getPasskey: (options: unknown) => mockGetPasskey(options),
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ router: { replace: (...args: unknown[]) => mockReplace(...args) } }))

const ON = { data: { data: { account: {}, mfa: { supported_types: ['webauthn'], passkey_login_enabled: true } } } }
const OPTIONS = { data: { data: { request_options: { publicKey: { challenge: 'c' } } } }, response: new Response() }
const CREDENTIAL = { id: 'credential' }
const FAILED = "That passkey didn't work. Try again, or log in another way."
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('PasskeySignIn', () => {
  const onError = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockSupported.mockReturnValue(true)
    mockConfig.mockResolvedValue(ON)
    mockOptions.mockResolvedValue(OPTIONS)
    mockGetPasskey.mockResolvedValue(CREDENTIAL)
  })

  it.each([
    ['the device has no passkeys', () => mockSupported.mockReturnValue(false)],
    ['allauth signs nobody in with one', () => mockConfig.mockResolvedValue({ data: { data: { account: {} } } })],
    ['allauth could not be asked', () => mockConfig.mockResolvedValue({ data: undefined })],
  ])('is not offered where %s', async (_, arrange) => {
    arrange()
    await render(<PasskeySignIn onError={onError} />)
    await settle()
    expect(screen.queryByTestId('login-passkey')).toBeNull()
  })

  it('signs in with the passkey the sheet gives for fresh options, and lands on home', async () => {
    mockLogin.mockResolvedValue({ data: { meta: { is_authenticated: true } }, response: new Response() })
    await render(<PasskeySignIn onError={onError} />)
    await waitFor(() => expect(screen.getByText('Log in with a passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('login-passkey'))
    expect(mockGetPasskey).toHaveBeenCalledWith({ publicKey: { challenge: 'c' } })
    expect(mockLogin).toHaveBeenCalledWith(CREDENTIAL)
    expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home')
    expect(onError).toHaveBeenCalledWith(undefined)
  })

  it('cannot be pressed again while a sign-in is under way', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockOptions.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await render(<PasskeySignIn onError={onError} />)
    await waitFor(() => expect(screen.getByTestId('login-passkey')).toBeTruthy())

    fireEvent.press(screen.getByTestId('login-passkey'))

    await waitFor(() => expect(screen.getByTestId('login-passkey').props.accessibilityState.disabled).toBe(true))
    answer(OPTIONS)
    await waitFor(() => expect(screen.getByTestId('login-passkey').props.accessibilityState.disabled).toBe(false))
  })

  it('does nothing when they dismiss the sheet', async () => {
    mockGetPasskey.mockResolvedValue(null)
    await render(<PasskeySignIn onError={onError} />)
    await waitFor(() => expect(screen.getByTestId('login-passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('login-passkey'))
    expect(mockLogin).not.toHaveBeenCalled()
    expect(onError).toHaveBeenLastCalledWith(undefined)
    expect(screen.getByTestId('login-passkey').props.accessibilityState.disabled).toBe(false)
  })

  it.each([
    [
      "allauth's words",
      () =>
        mockLogin.mockResolvedValue({
          error: { status: 400, errors: [{ message: 'Unknown key.' }] },
          response: new Response(),
        }),
      'Unknown key.',
    ],
    [
      'how long to wait for an answer',
      () =>
        mockLogin.mockResolvedValue({ response: new Response(null, { status: 429, headers: { 'Retry-After': '4' } }) }),
      'Too many requests. Try again in 4 seconds.',
    ],
    [
      'how long to wait for a challenge',
      () =>
        mockOptions.mockResolvedValue({
          response: new Response(null, { status: 429, headers: { 'Retry-After': '4' } }),
        }),
      'Too many requests. Try again in 4 seconds.',
    ],
    [
      'its own words when nobody was let in',
      () => mockLogin.mockResolvedValue({ data: { meta: { is_authenticated: false } }, response: new Response() }),
      FAILED,
    ],
    ['its own words without options', () => mockOptions.mockResolvedValue({ response: new Response() }), FAILED],
    ['its own words when the sheet fails', () => mockGetPasskey.mockRejectedValue(new Error('no')), FAILED],
  ])('says why it could not, in %s', async (_, arrange, said) => {
    arrange()
    await render(<PasskeySignIn onError={onError} />)
    await waitFor(() => expect(screen.getByTestId('login-passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('login-passkey'))
    expect(onError).toHaveBeenLastCalledWith(said)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it.each([['config'], ['options'], ['sheet'], ['answer'], ['failure']])(
    'heeds nothing it hears after the screen has gone: the %s',
    async (late) => {
      let release: (value: unknown) => void = () => undefined
      const held = new Promise((resolve) => (release = resolve))
      if (late === 'config') mockConfig.mockReturnValue(held)
      if (late === 'options') mockOptions.mockReturnValue(held)
      if (late === 'sheet') mockGetPasskey.mockReturnValue(held)
      if (late === 'answer') mockLogin.mockReturnValue(held)
      if (late === 'failure') mockGetPasskey.mockReturnValue(held.then(() => Promise.reject(new Error('no'))))
      const view = await render(<PasskeySignIn onError={onError} />)
      if (late !== 'config') {
        await waitFor(() => expect(screen.getByTestId('login-passkey')).toBeTruthy())
        // Not awaited: the answer stays out until the screen has gone.
        fireEvent.press(screen.getByTestId('login-passkey'))
      }
      await new Promise((resolve) => setTimeout(resolve, 10))
      await view.unmount()
      onError.mockClear()
      const answers: Record<string, unknown> = { config: ON, options: OPTIONS, sheet: CREDENTIAL }
      release(answers[late] ?? { data: { meta: { is_authenticated: true } }, response: new Response() })
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(mockReplace).not.toHaveBeenCalled()
      expect(onError).not.toHaveBeenCalled()
      if (late === 'options') expect(mockGetPasskey).not.toHaveBeenCalled()
      if (late === 'sheet') expect(mockLogin).not.toHaveBeenCalled()
    }
  )
})
