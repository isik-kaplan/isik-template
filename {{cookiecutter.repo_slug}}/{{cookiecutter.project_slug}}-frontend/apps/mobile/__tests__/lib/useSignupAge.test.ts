import { useSignupAge } from '@/lib/useSignupAge'

import { act, renderHook, waitFor } from '@testing-library/react-native'

let mockAccount: object | undefined
jest.mock('@/lib/authConfig', () => ({
  authConfig: async () => ({ data: mockAccount && { data: { account: mockAccount } } }),
}))
const mockStoreSays = jest.fn()
jest.mock('@/lib/storeAge', () => ({ storeSays: (...args: unknown[]) => mockStoreSays(...args) }))
const mockLed = jest.fn()
jest.mock('@/lib/ageGate', () => ({ led: (...args: unknown[]) => mockLed(...args) }))
const mockLogout = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ logout: async () => mockLogout() }) }))
const mockNote = jest.fn()
const mockNoted = jest.fn()
jest.mock('@/lib/age', () => ({
  ...jest.requireActual('@/lib/age'),
  deviceTimeZone: () => 'Europe/Istanbul',
  noteTurnedAway: async () => mockNote(),
  wasTurnedAway: async () => mockNoted(),
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ router: { replace: (...args: unknown[]) => mockReplace(...args) } }))

const ASKING = { minimum_age: 13, store_age_check: false, store_age_regions: [] }
const WITH_STORE = { minimum_age: 13, store_age_check: true, store_age_regions: ['US'] }
const refused = (code: string, param = 'birth_date') => ({ errors: [{ code, param, message: 'No.' }] })

async function asked(account: object = ASKING) {
  mockAccount = account
  const hook = await renderHook(() => useSignupAge())
  await waitFor(() => expect(hook.result.current.asked).toBe(true))
  return hook
}

describe('useSignupAge', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockNoted.mockReturnValue(false)
    mockLed.mockReturnValue(false)
  })

  it.each([undefined, { minimum_age: 0 }])('asks nothing and sends nothing with %o set', async (account) => {
    mockAccount = account
    mockNoted.mockReturnValue(true)
    const { result } = await renderHook(() => useSignupAge())
    await act(async () => undefined)

    expect([result.current.asked, result.current.missing, result.current.sent]).toEqual([false, false, {}])
    expect(await result.current.stopped()).toBe(false)
    expect(mockStoreSays).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('wants a date once an age is set, and sends it with the time zone', async () => {
    const { result } = await asked()
    expect(result.current.missing).toBe(true)
    expect(mockReplace).not.toHaveBeenCalled()

    await act(async () => result.current.setBirthDate('2001-07-03'))

    expect(result.current.missing).toBe(false)
    expect(result.current.sent).toEqual({ birth_date: '2001-07-03', time_zone: 'Europe/Istanbul' })
    expect(await result.current.stopped()).toBe(false)
    expect(mockStoreSays).not.toHaveBeenCalled()
  })

  it('stops a second try on the same phone', async () => {
    mockNoted.mockReturnValue(true)
    await asked()

    await waitFor(() => expect(mockReplace.mock.calls).toEqual([['/too-young']]))
  })

  it('does nothing for a screen that is gone', async () => {
    mockAccount = ASKING
    mockNoted.mockReturnValue(true)
    const { unmount } = await renderHook(() => useSignupAge())
    // Answered in the same tick the screen left.
    await unmount()
    mockReplace.mockClear()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('asks the store first, and drops what a provider said of somebody it calls too young', async () => {
    mockStoreSays.mockResolvedValue('too_young')
    mockLed.mockReturnValue(true)
    const { result } = await asked(WITH_STORE)

    expect(await result.current.stopped()).toBe(true)

    expect(mockStoreSays.mock.calls).toEqual([[13, ['US']]])
    expect(mockLed.mock.calls).toEqual([['too_young', false]])
    expect([mockNote, mockLogout].map((each) => each.mock.calls.length)).toEqual([1, 1])
  })

  it.each([
    ['confirm_first', true],
    ['old_enough', false],
  ])('leaves the rest where it is for %s', async (answer, leads) => {
    mockStoreSays.mockResolvedValue(answer)
    mockLed.mockReturnValue(leads)
    const { result } = await asked(WITH_STORE)

    expect(await result.current.stopped()).toBe(leads)
    expect(mockNote).not.toHaveBeenCalled()
    expect(mockLogout).not.toHaveBeenCalled()
  })

  it('notes a refusal as too young, and ends at the screen that says so', async () => {
    const { result } = await asked()

    await act(async () => expect(await result.current.turnedAway(refused('too_young'))).toBe(true))

    expect(mockNote).toHaveBeenCalledTimes(1)
    expect(mockReplace.mock.calls).toEqual([['/too-young']])
  })

  it.each([
    ['required', 'birth_date', true],
    ['email_taken', 'email', false],
  ])('shows the fields after all for %s on %s: %s', async (code, param, shown) => {
    mockAccount = undefined
    const { result } = await renderHook(() => useSignupAge())

    await act(async () => expect(await result.current.turnedAway(refused(code, param))).toBe(false))

    expect(result.current.asked).toBe(shown)
    expect(mockReplace).not.toHaveBeenCalled()
    expect(mockNote).not.toHaveBeenCalled()
  })
})
