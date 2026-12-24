import { usePasswordMinLength } from '@/lib/usePasswordMinLength'

import { renderHook, waitFor } from '@testing-library/react-native'

const mockConfig = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ config: mockConfig }) }))

type Config = { data?: { data: { account: { password_min_length?: number | null } } } }

describe('usePasswordMinLength', () => {
  beforeEach(() => jest.clearAllMocks())

  it('is unknown while the server has not answered, then what it answered, asked for once', async () => {
    let answer: (value: Config) => void = () => undefined
    mockConfig.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => usePasswordMinLength())
    expect(result.current).toBeNull()

    answer({ data: { data: { account: { password_min_length: 12 } } } })

    await waitFor(() => expect(result.current).toBe(12))
    expect(mockConfig).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['failed', { data: undefined }],
    ['came from an older server', { data: { data: { account: {} } } }],
    ['names no length', { data: { data: { account: { password_min_length: null } } } }],
  ])('stays unknown when the answer %s', async (_, config: Config) => {
    mockConfig.mockResolvedValue(config)
    const { result } = await renderHook(() => usePasswordMinLength())

    await waitFor(() => expect(mockConfig).toHaveBeenCalled())
    expect(result.current).toBeNull()
  })
})
