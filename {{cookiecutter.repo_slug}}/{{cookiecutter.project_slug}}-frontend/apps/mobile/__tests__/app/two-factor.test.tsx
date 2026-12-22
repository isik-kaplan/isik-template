import TwoFactor from '@/app/two-factor'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockCompleteMfaChallenge = jest.fn()
const mockSession = jest.fn()
const mockChallengeOptions = jest.fn()
const mockCompleteWebauthn = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    completeMfaChallenge: (...args: unknown[]) => mockCompleteMfaChallenge(...args),
    session: () => mockSession(),
    webauthnChallengeOptions: () => mockChallengeOptions(),
    completeWebauthnChallenge: (credential: unknown) => mockCompleteWebauthn(credential),
  }),
}))
const mockSupported = jest.fn()
const mockGetPasskey = jest.fn()
jest.mock('@/lib/passkeys', () => ({
  passkeysSupported: () => mockSupported(),
  getPasskey: (options: unknown) => mockGetPasskey(options),
}))

const PENDING = (types: string[]) => ({
  data: undefined,
  error: { status: 401, data: { flows: [{ id: 'mfa_authenticate', is_pending: true, types }] } },
})
const OPTIONS = { data: { data: { request_options: { publicKey: { challenge: 'c' } } } } }
const CREDENTIAL = { id: 'credential' }

const mockReplace = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: { replace: (...args: unknown[]) => mockReplace(...args) },
    Link: ({ children, testID }: { children: unknown; testID?: string }) => <Text testID={testID}>{children}</Text>,
  }
})

describe('TwoFactor', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSupported.mockReturnValue(false)
  })

  it('finishes the login with the code, trimmed, and lands on home', async () => {
    mockCompleteMfaChallenge.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), ' 123456 ')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
    expect(mockCompleteMfaChallenge).toHaveBeenCalledWith('123456')
  })

  it('shows the heading, hint, and a numeric code field that the OS can autofill', async () => {
    await render(<TwoFactor />)
    expect(screen.getByTestId('two-factor-heading').props.children).toBe('Two-factor authentication')
    expect(screen.getByTestId('two-factor-hint').props.children).toContain('recovery codes')
    const input = screen.getByTestId('two-factor-code-input')
    expect(input.props.placeholder).toBe('Code')
    expect(input.props.keyboardType).toBe('number-pad')
    expect(input.props.autoComplete).toBe('one-time-code')
    expect(input.props.textContentType).toBe('oneTimeCode')
    expect(input.props.value).toBe('')
  })

  it('refuses to submit an empty or blank code', async () => {
    await render(<TwoFactor />)
    expect(screen.getByTestId('two-factor-submit').props.accessibilityState.disabled).toBe(true)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '   ')
    expect(screen.getByTestId('two-factor-submit').props.accessibilityState.disabled).toBe(true)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '1')
    expect(screen.getByTestId('two-factor-submit').props.accessibilityState.disabled).toBe(false)
  })

  it("shows the server's reason for a wrong code and stays put", async () => {
    mockCompleteMfaChallenge.mockResolvedValue({
      data: undefined,
      error: { errors: [{ code: 'incorrect_code', message: 'Incorrect code.' }] },
    })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '000000')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() => expect(screen.getByTestId('two-factor-error').props.children).toBe('Incorrect code.'))
    expect(mockReplace).not.toHaveBeenCalled()
    expect(screen.getByTestId('two-factor-submit-label').props.children).toBe('Verify')
  })

  it('falls back to its own message when the refusal names no reason', async () => {
    mockCompleteMfaChallenge.mockResolvedValue({ data: undefined, error: {} })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '000000')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() =>
      expect(screen.getByTestId('two-factor-error').props.children).toBe("That code didn't work. Try again.")
    )
  })

  it('does not count a pending, unauthenticated answer as signed in', async () => {
    mockCompleteMfaChallenge.mockResolvedValue({ data: { meta: { is_authenticated: false } }, error: undefined })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '123456')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() => expect(screen.getByTestId('two-factor-error')).toBeTruthy())
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('shows a submitting state and clears an old error while the code is checked', async () => {
    mockCompleteMfaChallenge.mockResolvedValueOnce({ data: undefined, error: {} })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '000000')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() => expect(screen.getByTestId('two-factor-error')).toBeTruthy())

    let resolve: (value: unknown) => void = () => undefined
    mockCompleteMfaChallenge.mockReturnValue(new Promise((done) => (resolve = done)))
    // Not awaited: fireEvent's act() would wait on the held-open promise.
    fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() => expect(screen.getByText('Verifying…')).toBeTruthy())
    expect(screen.queryByTestId('two-factor-error')).toBeNull()
    expect(screen.getByTestId('two-factor-submit').props.accessibilityState.disabled).toBe(true)
    resolve({ data: { meta: { is_authenticated: true } }, error: undefined })
    await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  })

  it('links back to the login screen', async () => {
    await render(<TwoFactor />)
    expect(screen.getByTestId('two-factor-login-link')).toBeTruthy()
    expect(screen.getByText('Back to log in')).toBeTruthy()
  })

  it('falls back to its own message when the refusal carries an empty error list', async () => {
    mockCompleteMfaChallenge.mockResolvedValue({ data: undefined, error: { errors: [] } })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '000000')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() =>
      expect(screen.getByTestId('two-factor-error').props.children).toBe("That code didn't work. Try again.")
    )
  })

  it('says how long to wait when refused for coming too often', async () => {
    mockCompleteMfaChallenge.mockResolvedValue({
      data: undefined,
      error: {},
      response: new Response(null, { status: 429, headers: { 'Retry-After': '12' } }),
    })
    await render(<TwoFactor />)
    await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '123456')
    await fireEvent.press(screen.getByTestId('two-factor-submit'))
    await waitFor(() =>
      expect(screen.getByTestId('two-factor-error').props.children).toBe('Too many requests. Try again in 12 seconds.')
    )
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('switches to a keyboard with letters for a recovery code, and back', async () => {
    await render(<TwoFactor />)
    const input = () => screen.getByTestId('two-factor-code-input')
    expect(input().props.autoCapitalize).toBe('none')
    expect(screen.getByText('Use a recovery code')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('two-factor-recovery-toggle'))
    expect(input().props.keyboardType).toBe('default')
    expect(screen.getByText('Use your authenticator app')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('two-factor-recovery-toggle'))
    expect(input().props.keyboardType).toBe('number-pad')
  })

  describe('with a passkey', () => {
    beforeEach(() => {
      mockSupported.mockReturnValue(true)
      mockSession.mockResolvedValue(PENDING(['totp', 'webauthn']))
      mockChallengeOptions.mockResolvedValue(OPTIONS)
      mockGetPasskey.mockResolvedValue(CREDENTIAL)
    })

    it.each([
      ['the device has none', () => mockSupported.mockReturnValue(false)],
      ['the sign-in takes none', () => mockSession.mockResolvedValue(PENDING(['totp']))],
      ['no sign-in is pending', () => mockSession.mockResolvedValue({ data: { status: 200 }, error: undefined })],
    ])('is not offered when %s', async (_, arrange) => {
      arrange()
      await render(<TwoFactor />)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(screen.queryByTestId('two-factor-passkey')).toBeNull()
    })

    it('signs in with the passkey the sheet gives for fresh options, and lands on home', async () => {
      mockCompleteWebauthn.mockResolvedValue({ data: { meta: { is_authenticated: true } }, response: new Response() })
      await render(<TwoFactor />)
      await waitFor(() => expect(screen.getByText('Use a passkey')).toBeTruthy())
      await fireEvent.press(screen.getByTestId('two-factor-passkey'))
      expect(mockGetPasskey).toHaveBeenCalledWith({ publicKey: { challenge: 'c' } })
      expect(mockCompleteWebauthn).toHaveBeenCalledWith(CREDENTIAL)
      expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home')
    })

    it('does nothing when they dismiss the sheet', async () => {
      mockGetPasskey.mockResolvedValue(null)
      await render(<TwoFactor />)
      await waitFor(() => expect(screen.getByTestId('two-factor-passkey')).toBeTruthy())
      await fireEvent.press(screen.getByTestId('two-factor-passkey'))
      expect(mockCompleteWebauthn).not.toHaveBeenCalled()
      expect(screen.queryByTestId('two-factor-error')).toBeNull()
      expect(screen.getByTestId('two-factor-passkey').props.accessibilityState.disabled).toBe(false)
    })

    it.each([
      [
        "allauth's words",
        () =>
          mockCompleteWebauthn.mockResolvedValue({
            error: { status: 400, errors: [{ message: 'Unknown key.' }] },
            response: new Response(),
          }),
        'Unknown key.',
      ],
      [
        'how long to wait',
        () =>
          mockCompleteWebauthn.mockResolvedValue({
            response: new Response(null, { status: 429, headers: { 'Retry-After': '4' } }),
          }),
        'Too many requests. Try again in 4 seconds.',
      ],
      [
        'its own words when not signed in',
        () =>
          mockCompleteWebauthn.mockResolvedValue({
            data: { meta: { is_authenticated: false } },
            response: new Response(),
          }),
        "That passkey didn't work. Try again, or use a code.",
      ],
      [
        'its own words without options',
        () => mockChallengeOptions.mockResolvedValue({ data: undefined }),
        "That passkey didn't work. Try again, or use a code.",
      ],
      [
        'its own words when the sheet fails',
        () => mockGetPasskey.mockRejectedValue(new Error('no')),
        "That passkey didn't work. Try again, or use a code.",
      ],
    ])('says why it could not, in %s', async (_, arrange, said) => {
      arrange()
      await render(<TwoFactor />)
      await waitFor(() => expect(screen.getByTestId('two-factor-passkey')).toBeTruthy())
      await fireEvent.press(screen.getByTestId('two-factor-passkey'))
      expect(screen.getByTestId('two-factor-error').props.children).toBe(said)
      expect(mockReplace).not.toHaveBeenCalled()
    })

    it('holds both buttons while a passkey is out, and clears an earlier refusal', async () => {
      mockGetPasskey.mockRejectedValueOnce(new Error('no'))
      await render(<TwoFactor />)
      await waitFor(() => expect(screen.getByTestId('two-factor-passkey')).toBeTruthy())
      await fireEvent.changeText(screen.getByTestId('two-factor-code-input'), '123456')
      await fireEvent.press(screen.getByTestId('two-factor-passkey'))
      expect(screen.getByTestId('two-factor-error')).toBeTruthy()
      mockChallengeOptions.mockReturnValue(new Promise(() => undefined))

      // Not awaited: fireEvent's act() would wait on the pending options.
      fireEvent.press(screen.getByTestId('two-factor-passkey'))

      await waitFor(() => expect(screen.queryByTestId('two-factor-error')).toBeNull())
      expect(screen.getByTestId('two-factor-passkey').props.accessibilityState.disabled).toBe(true)
      expect(screen.getByTestId('two-factor-submit').props.accessibilityState.disabled).toBe(true)
    })

    it.each([['session'], ['options'], ['sheet'], ['answer'], ['failure']])(
      'heeds nothing it hears after the screen has gone: the %s',
      async (late) => {
        let settle: (value: unknown) => void = () => undefined
        const held = new Promise((resolve) => (settle = resolve))
        if (late === 'session') mockSession.mockReturnValue(held)
        if (late === 'options') mockChallengeOptions.mockReturnValue(held)
        if (late === 'sheet') mockGetPasskey.mockReturnValue(held)
        if (late === 'answer') mockCompleteWebauthn.mockReturnValue(held)
        if (late === 'failure') mockGetPasskey.mockReturnValue(held.then(() => Promise.reject(new Error('no'))))
        const view = await render(<TwoFactor />)
        if (late !== 'session') {
          await waitFor(() => expect(screen.getByTestId('two-factor-passkey')).toBeTruthy())
          // Not awaited: the answer stays out until the screen has gone.
          fireEvent.press(screen.getByTestId('two-factor-passkey'))
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
        await view.unmount()
        const answers: Record<string, unknown> = { session: PENDING(['webauthn']), options: OPTIONS, sheet: CREDENTIAL }
        settle(answers[late] ?? { data: { meta: { is_authenticated: true } } })
        await new Promise((resolve) => setTimeout(resolve, 10))
        expect(mockReplace).not.toHaveBeenCalled()
        if (late === 'options') expect(mockGetPasskey).not.toHaveBeenCalled()
        if (late === 'sheet') expect(mockCompleteWebauthn).not.toHaveBeenCalled()
      }
    )
  })
})
