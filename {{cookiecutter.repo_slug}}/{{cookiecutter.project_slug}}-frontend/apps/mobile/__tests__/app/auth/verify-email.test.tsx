import VerifyEmail from '@/app/auth/verify-email/[key]'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockVerifyEmail = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({ verifyEmail: (...args: unknown[]) => mockVerifyEmail(...args) }),
}))

const mockReplace = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: { replace: (...args: unknown[]) => mockReplace(...args) },
    useLocalSearchParams: () => ({ key: 'the-key' }),
    Link: ({ children, testID }: { children: unknown; testID?: string }) => <Text testID={testID}>{children}</Text>,
  }
})

const answer = (status: number, error?: unknown, headers: Record<string, string> = {}) => ({
  error,
  response: new Response(null, { status, headers }),
})

describe('VerifyEmail', () => {
  beforeEach(() => jest.clearAllMocks())

  it('waits for a press before confirming, so a mail scanner opening the link confirms nothing', async () => {
    await render(<VerifyEmail />)

    expect(screen.getByTestId('verify-email-heading').props.children).toBe('Confirm your email address')
    expect(screen.getByTestId('verify-email-submit-label').props.children).toBe('Confirm email address')
    expect(screen.getByText('Back to log in')).toBeTruthy()
    expect(screen.queryByTestId('verify-email-error')).toBeNull()
    expect(mockVerifyEmail).not.toHaveBeenCalled()
  })

  it.each([
    ['signs in', answer(200), '/(authenticated)/home'],
    ['is done, but not signed in', answer(401, { status: 401, meta: { is_authenticated: false } }), '/login'],
    [
      'leaves a phone to verify',
      answer(401, { status: 401, data: { flows: [{ id: 'verify_phone', is_pending: true }] } }),
      '/verify-phone',
    ],
  ])('confirms with the link key, and goes on when the confirmation %s', async (_, reply, where) => {
    mockVerifyEmail.mockResolvedValue(reply)
    await render(<VerifyEmail />)

    await fireEvent.press(screen.getByTestId('verify-email-submit'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(where))
    expect(mockVerifyEmail).toHaveBeenCalledWith('the-key')
  })

  it.each([
    [
      'the link is spent',
      answer(400, { errors: [{ message: 'Bad key.' }] }),
      'That verification link is no longer valid.',
    ],
    ['the server is unreachable', answer(503, { unreachable: true }), 'That verification link is no longer valid.'],
    ['throttled', answer(429), 'Too many requests. Wait a moment, then try again.'],
  ])('stays, saying why, when %s', async (_, reply, said) => {
    mockVerifyEmail.mockResolvedValue(reply)
    await render(<VerifyEmail />)

    await fireEvent.press(screen.getByTestId('verify-email-submit'))

    await waitFor(() => expect(screen.getByTestId('verify-email-error').props.children).toBe(said))
    expect(mockReplace).not.toHaveBeenCalled()
    expect(screen.getByTestId('verify-email-submit-label').props.children).toBe('Confirm email address')
  })

  it('says it is confirming while the answer is on its way, and clears an earlier error', async () => {
    mockVerifyEmail.mockResolvedValueOnce(answer(429))
    await render(<VerifyEmail />)
    await fireEvent.press(screen.getByTestId('verify-email-submit'))
    await waitFor(() => expect(screen.getByTestId('verify-email-error')).toBeTruthy())
    let settle: (value: unknown) => void = () => undefined
    mockVerifyEmail.mockReturnValue(new Promise((resolve) => (settle = resolve)))

    // Not awaited: fireEvent's act() would wait on the pending confirmation.
    fireEvent.press(screen.getByTestId('verify-email-submit'))

    await waitFor(() => expect(screen.getByTestId('verify-email-submit-label').props.children).toBe('Confirming…'))
    expect(screen.queryByTestId('verify-email-error')).toBeNull()
    expect(screen.getByTestId('verify-email-submit').props.accessibilityState.disabled).toBe(true)
    settle(answer(200))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
  })
})
