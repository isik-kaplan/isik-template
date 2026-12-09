import {
  type SecondFactor,
  formatDay,
  mustEnroll,
  requiredFrom,
  useSecondFactor,
  useTotpSupported,
} from '@/lib/secondFactor'

import { act, renderHook, waitFor } from '@testing-library/react-native'

const mockMe = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ me: () => mockMe() }) }))
const mockConfig = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ config: () => mockConfig() }) }))

const NOT_REQUIRED: SecondFactor = { required: false, required_from: null, reason: null, has: false }
const REQUIRED_NOW: SecondFactor = { required: true, required_from: null, reason: 'policy', has: false }
const REQUIRED_LATER: SecondFactor = { required: true, required_from: '2027-06-01', reason: 'policy', has: false }

describe('mustEnroll', () => {
  it.each([
    ['not answered yet', undefined, false],
    ['not required', NOT_REQUIRED, false],
    ['required now, without one', REQUIRED_NOW, true],
    ['required now, with one', { ...REQUIRED_NOW, has: true }, false],
    ['required from a day still ahead', REQUIRED_LATER, false],
  ])('%s', (_, secondFactor, expected) => {
    expect(mustEnroll(secondFactor)).toBe(expected)
  })
})

describe('requiredFrom', () => {
  it.each([
    ['not answered yet', undefined, null],
    ['not required', { ...NOT_REQUIRED, required_from: '2027-06-01' }, null],
    ['required now', REQUIRED_NOW, null],
    ['required later, without one', REQUIRED_LATER, '2027-06-01'],
    ['required later, with one', { ...REQUIRED_LATER, has: true }, null],
  ])('%s', (_, secondFactor, expected) => {
    expect(requiredFrom(secondFactor)).toBe(expected)
  })
})

describe('formatDay', () => {
  it('writes the day out in the given language, the same day wherever the phone is', () => {
    expect(formatDay('2027-06-01', 'en')).toBe('June 1, 2027')
    expect(formatDay('2027-12-31', 'en')).toBe('December 31, 2027')
  })
})

describe('useSecondFactor', () => {
  beforeEach(() => jest.clearAllMocks())

  it('is unknown until users/me answers, then says what it answered', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockMe.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => useSecondFactor())
    expect(result.current).toBeUndefined()

    answer({ data: { second_factor: REQUIRED_LATER } })

    await waitFor(() => expect(result.current).toEqual(REQUIRED_LATER))
    expect(mockMe).toHaveBeenCalledTimes(1)
  })

  it('stays unknown after a failed answer', async () => {
    mockMe.mockResolvedValue({ data: undefined })
    const { result } = await renderHook(() => useSecondFactor())
    await waitFor(() => expect(mockMe).toHaveBeenCalled())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(result.current).toBeUndefined()
  })
})

describe('useTotpSupported', () => {
  beforeEach(() => jest.clearAllMocks())

  it('is off until allauth answers, then on when it supports an authenticator app', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockConfig.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => useTotpSupported())
    expect(result.current).toBe(false)

    answer({ data: { data: { account: {}, mfa: { supported_types: ['recovery_codes', 'totp'] } } } })

    await waitFor(() => expect(result.current).toBe(true))
    expect(mockConfig).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['MFA is switched off', { data: { data: { account: {}, mfa: { supported_types: [] } } } }],
    ['only passkeys are offered', { data: { data: { account: {}, mfa: { supported_types: ['webauthn'] } } } }],
    ['allauth has no MFA at all', { data: { data: { account: {} } } }],
    ['allauth answers with a failure', { data: undefined }],
  ])('stays off when %s', async (_, answer) => {
    mockConfig.mockResolvedValue(answer)
    const { result } = await renderHook(() => useTotpSupported())
    await waitFor(() => expect(mockConfig).toHaveBeenCalled())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(result.current).toBe(false)
  })
})

describe('after unmount', () => {
  it.each<[string, jest.Mock, () => unknown]>([
    ['useSecondFactor', mockMe, () => useSecondFactor()],
    ['useTotpSupported', mockConfig, () => useTotpSupported()],
  ])('%s sets nothing once its screen is gone', async (_, mock, hook) => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    let answer: (value: unknown) => void = () => undefined
    mock.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { unmount } = await renderHook(hook)
    await unmount()
    answer({ data: { second_factor: REQUIRED_NOW, data: { account: {}, mfa: { supported_types: ['totp'] } } } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
})

describe('when the answer never comes', () => {
  // Two cases rather than an it.each: the hooks hold different types, which one table can't carry.
  it('useSecondFactor stays unanswered when the request throws, as with a locked keychain', async () => {
    mockMe.mockRejectedValue(new Error('The keychain is locked'))
    const { result } = await renderHook(() => useSecondFactor())
    await waitFor(() => expect(mockMe).toHaveBeenCalled())

    expect(result.current).toBeUndefined()
  })

  it('useTotpSupported stays false when the request throws, as with a locked keychain', async () => {
    mockConfig.mockRejectedValue(new Error('The keychain is locked'))
    const { result } = await renderHook(() => useTotpSupported())
    await waitFor(() => expect(mockConfig).toHaveBeenCalled())

    expect(result.current).toBe(false)
  })
})
