import { useInvitedAs } from '@/lib/useInvitedAs'

import { renderHook, waitFor } from '@testing-library/react-native'

const mockCarriedInvitation = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ carriedInvitation: () => mockCarriedInvitation() }) }))

const INVITED = { email: 'new@example.test', invited_by: 'Ada' }

describe('useInvitedAs', () => {
  beforeEach(() => jest.clearAllMocks())

  it('names the address an invitation sent to one alone must sign up with, and its sender', async () => {
    mockCarriedInvitation.mockResolvedValue({ data: { carried: true, ...INVITED } })

    const { result } = await renderHook(() => useInvitedAs())

    await waitFor(() => expect(result.current).toEqual(INVITED))
    expect(mockCarriedInvitation).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['the invitation is bound to no address', { data: { carried: true, email: null, invited_by: null } }],
    ['the server could not say', { data: undefined }],
  ])('is nothing when %s', async (_, answer) => {
    mockCarriedInvitation.mockResolvedValue(answer)

    const { result } = await renderHook(() => useInvitedAs())

    await waitFor(() => expect(mockCarriedInvitation).toHaveBeenCalled())
    expect(result.current).toBeUndefined()
  })

  it('ignores an answer that comes after it has gone', async () => {
    let settle: (value: unknown) => void = () => undefined
    mockCarriedInvitation.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    const { result, unmount } = await renderHook(() => useInvitedAs())
    await unmount()

    settle({ data: { carried: true, ...INVITED } })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(result.current).toBeUndefined()
  })
})
