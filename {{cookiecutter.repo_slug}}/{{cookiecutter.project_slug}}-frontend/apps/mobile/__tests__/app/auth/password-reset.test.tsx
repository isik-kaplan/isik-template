import PasswordReset from '@/app/auth/password-reset/[key]'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockResetPassword = jest.fn()
const mockConfig = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({ resetPassword: (...args: unknown[]) => mockResetPassword(...args), config: () => mockConfig() }),
}))

const mockReplace = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: { replace: (...args: unknown[]) => mockReplace(...args) },
    useLocalSearchParams: () => ({ key: 'the-key' }),
    Link: ({ children, testID }: { children: unknown; testID?: string }) => <Text testID={testID}>{children}</Text>,
    Redirect: ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>,
  }
})

const answer = (status: number, error?: unknown, headers: Record<string, string> = {}) => ({
  error,
  response: new Response(null, { status, headers }),
})

const asking = (length: number | null) => ({ data: { data: { account: { password_min_length: length } } } })

async function typed(password: string, again = password) {
  await render(<PasswordReset />)
  await fireEvent.changeText(screen.getByTestId('password-input'), password)
  await fireEvent.changeText(screen.getByTestId('password-again-input'), again)
  await fireEvent.press(screen.getByTestId('password-reset-submit'))
}

describe('PasswordReset', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockConfig.mockResolvedValue(asking(12))
  })

  it('asks for the new password twice, with a way back to log in', async () => {
    await render(<PasswordReset />)

    expect(screen.getByTestId('password-reset-heading').props.children).toBe('Set a new password')
    expect(screen.getByTestId('password-input').props.placeholder).toBe('New password')
    expect(screen.getByTestId('password-input').props.secureTextEntry).toBe(true)
    expect(screen.getByTestId('password-again-input').props.placeholder).toBe('New password again')
    expect(screen.getByTestId('password-again-input').props.secureTextEntry).toBe(true)
    expect(screen.getByTestId('password-reset-submit-label').props.children).toBe('Set new password')
    expect(screen.getByTestId('password-input').props.value).toBe('')
    expect(screen.getByTestId('password-again-input').props.value).toBe('')
    expect(screen.getByText('Back to log in')).toBeTruthy()
    expect(screen.queryByTestId('password-reset-error')).toBeNull()
  })

  it('takes a password of exactly 12 characters, clearing an earlier refusal', async () => {
    mockResetPassword.mockReturnValue(new Promise(() => undefined))
    await typed('short')
    expect(screen.getByTestId('password-reset-error')).toBeTruthy()
    await fireEvent.changeText(screen.getByTestId('password-input'), 'twelve-chars')
    await fireEvent.changeText(screen.getByTestId('password-again-input'), 'twelve-chars')

    // Not awaited: fireEvent's act() would wait on the pending reset.
    fireEvent.press(screen.getByTestId('password-reset-submit'))

    await waitFor(() => expect(mockResetPassword).toHaveBeenCalledWith('the-key', 'twelve-chars'))
    expect(screen.queryByTestId('password-reset-error')).toBeNull()
  })

  it.each([
    ['too short', 'short', 'short', 'Use at least 12 characters.'],
    ['typed differently', 'long-enough-pass', 'long-enough-pasS', "The two passwords don't match."],
  ])('refuses a password %s without asking the server', async (_, password, again, said) => {
    await typed(password, again)

    expect(screen.getByTestId('password-reset-error').props.children).toBe(said)
    expect(mockResetPassword).not.toHaveBeenCalled()
  })

  it('sends a short password while the minimum is unknown, and shows what the server says of it', async () => {
    mockConfig.mockResolvedValue({ data: undefined })
    mockResetPassword.mockResolvedValue(answer(400, { errors: [{ message: 'Too short.' }] }))

    await typed('short')

    await waitFor(() => expect(screen.getByTestId('password-reset-error').props.children).toBe('Too short.'))
    expect(mockResetPassword).toHaveBeenCalledWith('the-key', 'short')
  })

  it.each([
    ['signs in', answer(200), '/(authenticated)/home'],
    ['is done, but not signed in', answer(401, { status: 401, meta: { is_authenticated: false } }), '/login'],
    [
      'leaves a second factor to give',
      answer(401, { status: 401, data: { flows: [{ id: 'mfa_authenticate', is_pending: true }] } }),
      '/two-factor',
    ],
    [
      'leaves a phone to verify',
      answer(401, { status: 401, data: { flows: [{ id: 'verify_phone', is_pending: true }] } }),
      '/verify-phone',
    ],
  ])('sets the password with the link key, and goes on when the reset %s', async (_, reply, where) => {
    mockResetPassword.mockResolvedValue(reply)

    await typed('a-new-password')

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(where))
    expect(mockResetPassword).toHaveBeenCalledWith('the-key', 'a-new-password')
  })

  it.each([
    ["the server's reason", answer(400, { errors: [{ message: 'Too common.' }] }), 'Too common.'],
    [
      'that the link is spent when the server says nothing',
      answer(400, { errors: [] }),
      'That reset link is no longer valid.',
    ],
    [
      'that the link is spent when the server is unreachable',
      answer(503, { unreachable: true }),
      'That reset link is no longer valid.',
    ],
    [
      'to wait when throttled',
      answer(429, undefined, { 'Retry-After': '30' }),
      'Too many requests. Try again in 30 seconds.',
    ],
  ])('stays, saying %s, when the reset is refused', async (_, reply, said) => {
    mockResetPassword.mockResolvedValue(reply)

    await typed('a-new-password')

    await waitFor(() => expect(screen.getByTestId('password-reset-error').props.children).toBe(said))
    expect(mockReplace).not.toHaveBeenCalled()
    expect(screen.getByTestId('password-reset-submit-label').props.children).toBe('Set new password')
  })

  it('says it is saving while the reset is in flight', async () => {
    let settle: (value: unknown) => void = () => undefined
    mockResetPassword.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    await render(<PasswordReset />)
    await fireEvent.changeText(screen.getByTestId('password-input'), 'a-new-password')
    await fireEvent.changeText(screen.getByTestId('password-again-input'), 'a-new-password')

    // Not awaited: fireEvent's act() would wait on the pending reset.
    fireEvent.press(screen.getByTestId('password-reset-submit'))

    await waitFor(() => expect(screen.getByTestId('password-reset-submit-label').props.children).toBe('Saving…'))
    expect(screen.getByTestId('password-reset-submit').props.accessibilityState.disabled).toBe(true)
    settle(answer(200))
    await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('sends anybody who reaches it back to log in when nobody signs in with a password', async () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'true'
    try {
      await render(<PasswordReset />)

      expect(screen.getByTestId('redirect').props.children).toBe('/login')
      expect(screen.queryByTestId('password-input')).toBeNull()
    } finally {
      process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
    }
  })
{%- endif %}
})
