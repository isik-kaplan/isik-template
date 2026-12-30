import { ProveWithApple } from '@/components/ProveWithApple'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as AppleAuthentication from 'expo-apple-authentication'

const mockFlows = jest.fn()
const mockNonce = jest.fn()
const mockProve = jest.fn()
const mockApple = jest.fn()
const mockSettle = jest.fn()
jest.mock('expo-apple-authentication', () => ({ isAvailableAsync: jest.fn() }))
jest.mock('@/lib/api', () => ({ getApi: () => ({ reauthenticationFlows: () => mockFlows() }) }))
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    providerReauthenticationNonce: () => mockNonce(),
    reauthenticateWithProviderToken: (...args: unknown[]) => mockProve(...args),
  }),
}))
jest.mock('@/lib/nativeSignIn', () => ({ signInWithApple: (nonce: string) => mockApple(nonce) }))
jest.mock('@/lib/proving', () => ({ settleProving: (proved: boolean) => mockSettle(proved) }))

const APPLE_FLOW = { id: 'provider_token_reauthenticate', providers: [{ id: 'apple', name: 'Apple' }] }
const TOKEN = { provider: 'apple', token: { id_token: 't' } }

function offered(flows: unknown[] = [APPLE_FLOW], available = true) {
  mockFlows.mockResolvedValue({ data: flows })
  jest.mocked(AppleAuthentication.isAvailableAsync).mockResolvedValue(available)
}

async function pressed() {
  await render(<ProveWithApple />)
  await waitFor(() => expect(screen.getByTestId('prove-with-apple')).toBeTruthy())
  await fireEvent.press(screen.getByTestId('prove-with-apple'))
}

describe('ProveWithApple', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'google,apple'
    mockNonce.mockResolvedValue({ data: { data: { nonce: 'n' } } })
    mockApple.mockResolvedValue(TOKEN)
  })
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED
    delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS
  })

  it("signs the server's nonce in with Apple and goes back once that proves it", async () => {
    offered()
    mockProve.mockResolvedValue({ data: {}, response: new Response(null, { status: 200 }) })

    await pressed()

    await waitFor(() => expect(mockSettle.mock.calls).toEqual([[true]]))
    expect(mockApple).toHaveBeenCalledWith('n')
    expect(mockProve).toHaveBeenCalledWith('apple', { id_token: 't' })
  })

  const APPLE = { id: 'apple', name: 'Apple' }
  const GOOGLE = { id: 'google', name: 'Google' }

  it('finds Apple among other ways and other providers', async () => {
    offered([{ id: 'reauthenticate' }, { ...APPLE_FLOW, providers: [GOOGLE, APPLE] }])
    await render(<ProveWithApple />)
    await waitFor(() => expect(screen.getByTestId('prove-with-apple')).toBeTruthy())
    expect(screen.getByTestId('prove-with-apple-label').props.children).toBe('Confirm with Apple')
  })

  it('asks nothing where Apple is not set up', async () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'google'
    offered()
    await render(<ProveWithApple />)
    expect(mockFlows).not.toHaveBeenCalled()
    expect(screen.queryByTestId('prove-with-apple')).toBeNull()
  })

  it.each([
    ['the phone has no Apple sign-in', () => offered([APPLE_FLOW], false)],
    ['the server offers no provider', () => offered([{ id: 'reauthenticate' }])],
    [
      "Apple is offered for the browser's way alone",
      () => offered([{ id: 'provider_reauthenticate', providers: [APPLE] }]),
    ],
    ['another provider is offered', () => offered([{ ...APPLE_FLOW, providers: [GOOGLE] }])],
    ['the server cannot be asked', () => mockFlows.mockRejectedValue(new Error('offline'))],
  ])('offers nothing when %s', async (_, arrange) => {
    offered()
    arrange()
    await render(<ProveWithApple />)
    await waitFor(() => expect(mockFlows).toHaveBeenCalled())
    await act(async () => undefined)
    expect(screen.queryByTestId('prove-with-apple')).toBeNull()
  })

  it('cannot be pressed twice, and clears an earlier refusal while it tries again', async () => {
    offered()
    mockProve.mockResolvedValue({ error: {}, response: new Response(null, { status: 400 }) })
    await pressed()
    await waitFor(() => expect(screen.getByTestId('prove-with-apple-error')).toBeTruthy())

    let close: (value: null) => void = () => undefined
    mockApple.mockReturnValue(new Promise((settle) => (close = settle)))
    fireEvent.press(screen.getByTestId('prove-with-apple'))

    await waitFor(() => expect(screen.getByTestId('prove-with-apple')).toBeDisabled())
    expect(screen.queryByTestId('prove-with-apple-error')).toBeNull()
    await act(async () => close(null))
    expect(screen.getByTestId('prove-with-apple')).toBeEnabled()
  })

  it('stays put, saying nothing, when they close the sheet', async () => {
    offered()
    mockApple.mockResolvedValue(null)

    await pressed()

    await waitFor(() => expect(mockApple).toHaveBeenCalled())
    expect(screen.getByTestId('prove-with-apple')).toBeEnabled()
    expect([mockProve.mock.calls.length, screen.queryByTestId('prove-with-apple-error')]).toEqual([0, null])
  })

  it.each([
    ['the server names a reason', { errors: [{ message: 'Nope.' }] }, 400, 'Nope.'],
    ['the server names none', {}, 400, "Apple could not confirm it's you. Try again."],
  ])('says why it failed when %s', async (_, error, status, shown) => {
    offered()
    mockProve.mockResolvedValue({ error, response: new Response(null, { status }) })

    await pressed()

    await waitFor(() => expect(screen.getByTestId('prove-with-apple-error').props.children).toBe(shown))
    expect(mockSettle).not.toHaveBeenCalled()
  })

  it('says so when no nonce could be had, or Apple threw', async () => {
    offered()
    mockNonce.mockResolvedValue({ data: undefined })
    await pressed()
    await waitFor(() => expect(screen.getByTestId('prove-with-apple-error')).toBeTruthy())
    expect(mockApple).not.toHaveBeenCalled()

    mockNonce.mockResolvedValue({ data: { data: { nonce: 'n' } } })
    mockApple.mockRejectedValue(new Error('boom'))
    await fireEvent.press(screen.getByTestId('prove-with-apple'))
    await waitFor(() => expect(mockApple).toHaveBeenCalled())
    expect(screen.getByTestId('prove-with-apple-error')).toBeTruthy()
  })
})
