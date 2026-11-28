import { useSignupOpen } from '@/lib/useSignupOpen'

import { renderHook, waitFor } from '@testing-library/react-native'

const mockConfig = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ config: mockConfig }) }))

type Config = { data?: { data: { account: { is_open_for_signup: boolean } } } }

describe('useSignupOpen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('is open while allauth has not answered, then says what it answered', async () => {
    let answer: (value: Config) => void = () => undefined
    mockConfig.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => useSignupOpen())
    expect(result.current).toBe(true)

    answer({ data: { data: { account: { is_open_for_signup: false } } } })

    await waitFor(() => expect(result.current).toBe(false))
    expect(mockConfig).toHaveBeenCalledTimes(1)
  })

  it('stays open when allauth answers with a failure', async () => {
    mockConfig.mockResolvedValue({ data: undefined })
    const { result } = await renderHook(() => useSignupOpen())

    await waitFor(() => expect(mockConfig).toHaveBeenCalled())
    expect(result.current).toBe(true)
  })
})
