import { ProveWithSecondFactor } from '@/components/ProveWithSecondFactor'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockAuthenticators = jest.fn()
const mockReauthenticateWithCode = jest.fn()
const mockReauthOptions = jest.fn()
const mockReauthWithWebauthn = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    authenticators: () => mockAuthenticators(),
    reauthenticateWithCode: (code: string) => mockReauthenticateWithCode(code),
    webauthnReauthenticationOptions: () => mockReauthOptions(),
    reauthenticateWithWebauthn: (credential: unknown) => mockReauthWithWebauthn(credential),
  }),
}))
const mockSupported = jest.fn()
const mockGetPasskey = jest.fn()
jest.mock('@/lib/passkeys', () => ({
  passkeysSupported: () => mockSupported(),
  getPasskey: (options: unknown) => mockGetPasskey(options),
}))
const OPTIONS = { data: { data: { request_options: { publicKey: { challenge: 'c' } } } } }
const CREDENTIAL = { id: 'credential' }
const PASSKEY_ONLY = { data: { data: [{ type: 'webauthn' }] } }
const mockSettle = jest.fn()
jest.mock('@/lib/proving', () => ({ settleProving: (proved: boolean) => mockSettle(proved) }))

const WITH_APP = { data: { data: [{ type: 'recovery_codes' }, { type: 'totp' }] } }

describe('ProveWithSecondFactor', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthenticators.mockResolvedValue(WITH_APP)
    mockSupported.mockReturnValue(true)
    mockReauthOptions.mockResolvedValue(OPTIONS)
    mockGetPasskey.mockResolvedValue(CREDENTIAL)
  })

  it.each([
    ['no second factor', { data: { data: [] } }],
    ['no answer', { data: undefined }],
  ])('offers nothing with %s', async (_, answer) => {
    mockAuthenticators.mockResolvedValue(answer)
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(mockAuthenticators).toHaveBeenCalled())
    expect(screen.queryByTestId('prove-second-factor-input')).toBeNull()
    expect(screen.queryByTestId('prove-passkey')).toBeNull()
  })

  it('offers nothing while it has not heard what they have', async () => {
    mockAuthenticators.mockReturnValue(new Promise(() => undefined))
    await render(<ProveWithSecondFactor />)
    expect(screen.queryByTestId('prove-second-factor-input')).toBeNull()
    expect(screen.queryByTestId('prove-passkey')).toBeNull()
  })

  it('takes a code from an app without recovery codes', async () => {
    mockAuthenticators.mockResolvedValue({ data: { data: [{ type: 'totp' }] } })
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-second-factor-input').props.placeholder).toBe('Code'))
    expect(screen.getByText('Confirm')).toBeTruthy()
  })

  it('takes a recovery code without an app, as a first passkey makes them', async () => {
    mockAuthenticators.mockResolvedValue({ data: { data: [{ type: 'recovery_codes' }] } })
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-second-factor-input')).toBeTruthy())
  })

  it('offers a passkey only where they have one and the device takes it', async () => {
    mockAuthenticators.mockResolvedValue(PASSKEY_ONLY)
    const view = await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByText('Use a passkey')).toBeTruthy())
    expect(screen.queryByTestId('prove-second-factor-input')).toBeNull()
    await view.unmount()

    mockSupported.mockReturnValue(false)
    await render(<ProveWithSecondFactor />)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByTestId('prove-passkey')).toBeNull()
  })

  it('proves it with the passkey the sheet gives for fresh options, then goes back', async () => {
    mockAuthenticators.mockResolvedValue(PASSKEY_ONLY)
    mockReauthWithWebauthn.mockResolvedValue({ data: { status: 200 }, response: new Response() })
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('prove-passkey'))
    expect(mockGetPasskey).toHaveBeenCalledWith({ publicKey: { challenge: 'c' } })
    expect(mockReauthWithWebauthn).toHaveBeenCalledWith(CREDENTIAL)
    expect(mockSettle.mock.calls).toEqual([[true]])
  })

  it('does nothing when they dismiss the sheet', async () => {
    mockAuthenticators.mockResolvedValue(PASSKEY_ONLY)
    mockGetPasskey.mockResolvedValue(null)
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('prove-passkey'))
    expect(mockReauthWithWebauthn).not.toHaveBeenCalled()
    expect(screen.queryByTestId('prove-second-factor-error')).toBeNull()
  })

  it.each([
    [
      "allauth's words",
      () =>
        mockReauthWithWebauthn.mockResolvedValue({
          error: { status: 400, errors: [{ message: 'Unknown key.' }] },
          response: new Response(),
        }),
      'Unknown key.',
    ],
    [
      'how long to wait',
      () =>
        mockReauthWithWebauthn.mockResolvedValue({
          response: new Response(null, { status: 429, headers: { 'Retry-After': '2' } }),
        }),
      'Too many requests. Try again in 2 seconds.',
    ],
    [
      'its own words',
      () => mockReauthWithWebauthn.mockResolvedValue({ error: { status: 400, errors: [] }, response: new Response() }),
      "That passkey didn't work. Try again.",
    ],
    [
      'its own words without options',
      () => mockReauthOptions.mockResolvedValue({ data: undefined }),
      "That passkey didn't work. Try again.",
    ],
    [
      'its own words when the sheet fails',
      () => mockGetPasskey.mockRejectedValue(new Error('no')),
      "That passkey didn't work. Try again.",
    ],
  ])('says why a passkey could not, in %s', async (_, arrange, said) => {
    arrange()
    mockAuthenticators.mockResolvedValue(PASSKEY_ONLY)
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('prove-passkey'))
    expect(screen.getByTestId('prove-second-factor-error').props.children).toBe(said)
    expect(screen.getByTestId('prove-passkey').props.accessibilityState.disabled).toBe(false)
    expect(mockSettle).not.toHaveBeenCalled()
  })

  it.each([['options'], ['sheet'], ['answer'], ['failure']])(
    'heeds no passkey answer after it has gone: the %s',
    async (late) => {
      mockAuthenticators.mockResolvedValue(PASSKEY_ONLY)
      let settle: (value: unknown) => void = () => undefined
      const held = new Promise((resolve) => (settle = resolve))
      if (late === 'options') mockReauthOptions.mockReturnValue(held)
      if (late === 'sheet') mockGetPasskey.mockReturnValue(held)
      if (late === 'answer') mockReauthWithWebauthn.mockReturnValue(held)
      if (late === 'failure') mockGetPasskey.mockReturnValue(held.then(() => Promise.reject(new Error('no'))))
      const view = await render(<ProveWithSecondFactor />)
      await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
      // Not awaited: the answer stays out until it has gone.
      fireEvent.press(screen.getByTestId('prove-passkey'))
      await new Promise((resolve) => setTimeout(resolve, 10))
      await view.unmount()
      const answers: Record<string, unknown> = { options: OPTIONS, sheet: CREDENTIAL }
      settle(answers[late] ?? { data: { status: 200 } })
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(mockSettle).not.toHaveBeenCalled()
      if (late === 'options') expect(mockGetPasskey).not.toHaveBeenCalled()
      if (late === 'sheet') expect(mockReauthWithWebauthn).not.toHaveBeenCalled()
    }
  )

  it('proves it with the trimmed code, then goes back to whatever asked', async () => {
    mockReauthenticateWithCode.mockResolvedValue({ data: { status: 200 }, error: undefined, response: new Response() })
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-second-factor-input')).toBeTruthy())
    expect(screen.getByTestId('prove-second-factor-hint').props.children).toBe(
      'Or enter a code from your authenticator app, or a recovery code.'
    )
    expect(screen.getByTestId('prove-second-factor-submit').props.accessibilityState.disabled).toBe(true)
    await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), '   ')
    expect(screen.getByTestId('prove-second-factor-submit').props.accessibilityState.disabled).toBe(true)
    await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), ' 123456 ')
    await fireEvent.press(screen.getByTestId('prove-second-factor-submit'))
    expect(mockReauthenticateWithCode).toHaveBeenCalledWith('123456')
    expect(mockSettle.mock.calls).toEqual([[true]])
  })

  it.each([
    [
      "allauth's words",
      { error: { status: 400, errors: [{ message: 'Wrong.' }] }, response: new Response() },
      'Wrong.',
    ],
    ['its own words', { error: { status: 400, errors: [] }, response: new Response() }, 'That code is not right.'],
    [
      'how long to wait',
      { error: undefined, response: new Response(null, { status: 429, headers: { 'Retry-After': '9' } }) },
      'Too many requests. Try again in 9 seconds.',
    ],
    ['its own words without a body', { error: undefined, response: new Response() }, 'That code is not right.'],
  ])('says why it could not, in %s, and lets them try again', async (_, answer, said) => {
    mockReauthenticateWithCode.mockResolvedValue({ data: undefined, ...answer })
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-second-factor-input')).toBeTruthy())
    await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), 'abcd1234')
    await fireEvent.press(screen.getByTestId('prove-second-factor-submit'))
    expect(screen.getByTestId('prove-second-factor-error').props.children).toBe(said)
    expect(screen.getByTestId('prove-second-factor-submit').props.accessibilityState.disabled).toBe(false)
    expect(mockSettle).not.toHaveBeenCalled()
  })

  it('holds the code while it is checked, and clears an earlier refusal', async () => {
    mockReauthenticateWithCode.mockResolvedValueOnce({ error: { status: 400, errors: [] }, response: new Response() })
    mockReauthenticateWithCode.mockReturnValueOnce(new Promise(() => undefined))
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-second-factor-input')).toBeTruthy())
    await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), '123456')
    await fireEvent.press(screen.getByTestId('prove-second-factor-submit'))
    expect(screen.getByTestId('prove-second-factor-error')).toBeTruthy()

    // Not awaited: fireEvent's act() would wait on the pending answer.
    fireEvent.press(screen.getByTestId('prove-second-factor-submit'))

    await waitFor(() => expect(screen.queryByTestId('prove-second-factor-error')).toBeNull())
    expect(screen.getByTestId('prove-second-factor-submit').props.accessibilityState.disabled).toBe(true)
  })

  it('holds the passkey while it is out, and clears an earlier refusal', async () => {
    mockAuthenticators.mockResolvedValue(PASSKEY_ONLY)
    mockGetPasskey.mockRejectedValueOnce(new Error('no'))
    await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-passkey')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('prove-passkey'))
    expect(screen.getByTestId('prove-second-factor-error')).toBeTruthy()
    mockReauthOptions.mockReturnValue(new Promise(() => undefined))

    // Not awaited: fireEvent's act() would wait on the pending options.
    fireEvent.press(screen.getByTestId('prove-passkey'))

    await waitFor(() => expect(screen.queryByTestId('prove-second-factor-error')).toBeNull())
    expect(screen.getByTestId('prove-passkey').props.accessibilityState.disabled).toBe(true)
  })

  it('heeds nothing it hears after it has gone', async () => {
    let listed: (value: unknown) => void = () => undefined
    mockAuthenticators.mockReturnValueOnce(new Promise((settle) => (listed = settle)))
    const early = await render(<ProveWithSecondFactor />)
    await early.unmount()
    listed(WITH_APP)

    let proved: (value: unknown) => void = () => undefined
    mockReauthenticateWithCode.mockReturnValue(new Promise((settle) => (proved = settle)))
    const view = await render(<ProveWithSecondFactor />)
    await waitFor(() => expect(screen.getByTestId('prove-second-factor-input')).toBeTruthy())
    await fireEvent.changeText(screen.getByTestId('prove-second-factor-input'), '123456')
    // Not awaited: the answer stays out until it has gone.
    fireEvent.press(screen.getByTestId('prove-second-factor-submit'))
    await waitFor(() => expect(mockReauthenticateWithCode).toHaveBeenCalled())
    await view.unmount()
    proved({ data: { status: 200 } })
    await new Promise((settle) => setTimeout(settle, 0))
    expect(mockSettle).not.toHaveBeenCalled()
  })
})
