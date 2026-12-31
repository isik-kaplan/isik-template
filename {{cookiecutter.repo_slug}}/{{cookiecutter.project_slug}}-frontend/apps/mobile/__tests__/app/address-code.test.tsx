import AddressCode from '@/app/address-code'
import { wentToAddressCode } from '@/lib/useAddressCode'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockAwaited = jest.fn()
const mockVerifyEmail = jest.fn()
const mockResend = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    awaitedEmailCode: () => mockAwaited(),
    verifyEmail: (...args: unknown[]) => mockVerifyEmail(...args),
    resendEmailCode: () => mockResend(),
  }),
}))

const mockReplace = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: { replace: (...args: unknown[]) => mockReplace(...args) },
    Link: ({ children, testID, href }: { children: unknown; testID?: string; href?: string }) => (
      <Text testID={testID} accessibilityHint={href}>
        {children}
      </Text>
    ),
  }
})

const refused = (status: number, error?: unknown) => ({
  data: undefined,
  error,
  response: new Response(null, { status }),
})
const wrong = refused(400, {
  status: 400,
  errors: [{ code: 'incorrect_code', param: 'key', message: 'Incorrect code.' }],
})

async function opened(invited_by: string | null = 'Ada') {
  mockAwaited.mockResolvedValue({ data: { status: 200, data: { email: 'new@example.test', invited_by } } })
  const view = await render(<AddressCode />)
  await waitFor(() => expect(screen.getByTestId('address-code-form')).toBeTruthy())
  return view
}

async function enter(code: string) {
  await fireEvent.changeText(screen.getByTestId('address-code-input'), code)
  await fireEvent.press(screen.getByTestId('address-code-submit'))
}

describe('AddressCode', () => {
  beforeEach(() => jest.clearAllMocks())

  it.each([
    ['Ada', "We mailed a code to new@example.test. Enter it to accept Ada's invitation."],
    [null, 'We mailed a code to new@example.test. Enter it to accept the invitation.'],
  ])('says where the code went and what it is for, sent by %s', async (invited_by, body) => {
    await opened(invited_by)

    expect(screen.getByTestId('address-code-heading').props.children).toBe('Confirm your address')
    expect(screen.getByTestId('address-code-body').props.children).toBe(body)
    const input = screen.getByTestId('address-code-input')
    expect([input.props.placeholder, input.props.autoComplete, input.props.textContentType, input.props.value]).toEqual(
      ['Code', 'one-time-code', 'oneTimeCode', '']
    )
    expect(screen.getByTestId('address-code-submit-label').props.children).toBe('Confirm')
    expect(screen.getByText('Mail me another code')).toBeTruthy()
    expect(screen.getByTestId('address-code-login-link').props.accessibilityHint).toBe('/login')
    expect(screen.getByText('Back to log in')).toBeTruthy()
  })

  it('goes to login when no code is awaited', async () => {
    mockAwaited.mockResolvedValue(refused(400))

    await render(<AddressCode />)

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(screen.queryByTestId('address-code-form')).toBeNull()
  })

  it('ignores an answer that comes after it has gone', async () => {
    let settle: (value: unknown) => void = () => undefined
    mockAwaited.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    const view = await render(<AddressCode />)
    await view.unmount()

    settle(refused(400))
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('cannot be sent empty, or as only spaces', async () => {
    await opened()
    expect(screen.getByTestId('address-code-submit').props.accessibilityState.disabled).toBe(true)
    await fireEvent.changeText(screen.getByTestId('address-code-input'), '   ')
    expect(screen.getByTestId('address-code-submit').props.accessibilityState.disabled).toBe(true)
  })

  it('sends the code, trimmed, and goes in', async () => {
    mockVerifyEmail.mockResolvedValue({ data: { meta: { is_authenticated: true } } })
    await opened()

    await enter(' ABCD-EFGH ')

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
    expect(mockVerifyEmail).toHaveBeenCalledWith('ABCD-EFGH')
    expect(screen.queryByTestId('address-code-error')).toBeNull()
  })

  it.each([
    ['a wrong one', wrong, 'Incorrect code.'],
    ['one that is over', refused(409), "That code doesn't work here any more. Log in again for a new one."],
    [
      'one refused without a word',
      refused(400, { status: 400, errors: [] }),
      "That code doesn't work here any more. Log in again for a new one.",
    ],
    ['too many', refused(429), 'Too many requests. Wait a moment, then try again.'],
  ])('says why a code was refused: %s', async (_, answer, message) => {
    mockVerifyEmail.mockResolvedValue(answer)
    await opened()

    await enter('WRONG')

    expect((await screen.findByTestId('address-code-error')).props.children).toBe(message)
    expect(screen.getByTestId('address-code-submit').props.accessibilityState.disabled).toBe(false)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('shows it is confirming, and clears an old error and notice, while the code is out', async () => {
    mockVerifyEmail.mockResolvedValueOnce(wrong)
    mockResend.mockResolvedValue({ response: new Response(null, { status: 200 }) })
    await opened()
    await enter('WRONG')
    await screen.findByTestId('address-code-error')
    await fireEvent.press(screen.getByTestId('address-code-resend'))
    await screen.findByTestId('address-code-notice')
    expect(screen.queryByTestId('address-code-error')).toBeNull()

    let finish: (value: unknown) => void = () => undefined
    mockVerifyEmail.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    // Not awaited: fireEvent's act() would wait on the held-open promise.
    fireEvent.press(screen.getByTestId('address-code-submit'))
    await waitFor(() => expect(screen.getByText('Confirming…')).toBeTruthy())
    expect(screen.queryByTestId('address-code-notice')).toBeNull()
    expect(screen.getByTestId('address-code-submit').props.accessibilityState.disabled).toBe(true)
    finish(wrong)
    await screen.findByTestId('address-code-error')
  })

  it('clears an old error while the next code is out', async () => {
    mockVerifyEmail.mockResolvedValueOnce(wrong)
    await opened()
    await enter('WRONG')
    await screen.findByTestId('address-code-error')

    let finish: (value: unknown) => void = () => undefined
    mockVerifyEmail.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    // Not awaited: fireEvent's act() would wait on the held-open promise.
    fireEvent.press(screen.getByTestId('address-code-submit'))
    await waitFor(() => expect(screen.queryByTestId('address-code-error')).toBeNull())
    finish(wrong)
    await screen.findByTestId('address-code-error')
  })

  it.each([
    [200, 'notice', 'Another code is on its way.'],
    [409, 'error', "Couldn't mail another code. Log in again for a new one."],
    [429, 'error', 'Too many requests. Wait a moment, then try again.'],
  ])('asks for another code, answered %s', async (status, kind, message) => {
    mockResend.mockResolvedValue({ response: new Response(null, { status }) })
    await opened()

    await fireEvent.press(screen.getByTestId('address-code-resend'))

    expect((await screen.findByTestId(`address-code-${kind}`)).props.children).toBe(message)
  })

  it('clears an old notice when no other code may go out', async () => {
    mockResend.mockResolvedValueOnce({ response: new Response(null, { status: 200 }) })
    await opened()
    await fireEvent.press(screen.getByTestId('address-code-resend'))
    await screen.findByTestId('address-code-notice')

    mockResend.mockResolvedValueOnce({ response: new Response(null, { status: 409 }) })
    await fireEvent.press(screen.getByTestId('address-code-resend'))

    await screen.findByTestId('address-code-error')
    expect(screen.queryByTestId('address-code-notice')).toBeNull()
  })
})

describe('wentToAddressCode', () => {
  beforeEach(() => jest.clearAllMocks())

  it('goes there while a code is awaited', async () => {
    mockAwaited.mockResolvedValue({ data: { status: 200, data: { email: 'new@example.test', invited_by: null } } })

    expect(await wentToAddressCode()).toBe(true)
    expect(mockReplace).toHaveBeenCalledWith('/address-code')
  })

  it('stays put for everybody else', async () => {
    mockAwaited.mockResolvedValue(refused(400))

    expect(await wentToAddressCode()).toBe(false)
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
