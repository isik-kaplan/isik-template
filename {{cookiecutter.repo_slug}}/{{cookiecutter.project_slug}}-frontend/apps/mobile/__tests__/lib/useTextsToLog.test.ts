import { authConfig } from '@/lib/authConfig'
import { useTextsToLog } from '@/lib/useTextsToLog'

import { renderHook, waitFor } from '@testing-library/react-native'

jest.mock('@/lib/authConfig', () => ({ authConfig: jest.fn() }))
const asked = authConfig as unknown as jest.Mock

describe('useTextsToLog', () => {
  it('takes it that texts go out until the server says', async () => {
    asked.mockReset().mockReturnValue(new Promise(() => undefined))
    const { result } = await renderHook(() => useTextsToLog())
    expect(result.current).toBe(false)
  })

  it.each([
    [true, { data: { data: { account: { texts_go_to_log: true } } } }],
    [false, { data: { data: { account: { texts_go_to_log: false } } } }],
    [false, { data: { data: { account: {} } } }],
    [false, { data: undefined }],
  ])('says %s once the server answered %j', async (expected, answer) => {
    asked.mockReset().mockResolvedValue(answer)
    const { result } = await renderHook(() => useTextsToLog())
    await waitFor(() => expect(result.current).toBe(expected))
    expect(asked).toHaveBeenCalledTimes(1)
  })
})
