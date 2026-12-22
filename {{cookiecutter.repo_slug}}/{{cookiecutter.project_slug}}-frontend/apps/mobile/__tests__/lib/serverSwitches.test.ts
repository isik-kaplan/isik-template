import { useServerSwitches } from '@/lib/serverSwitches'

import { act, renderHook, waitFor } from '@testing-library/react-native'

const mockMe = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ me: () => mockMe() }) }))

const OFF = { selfDeletion: false{% if cookiecutter.oauth_provider != "excluded" %}, applicationsOn: false{% endif %} }

describe('useServerSwitches', () => {
  beforeEach(() => jest.clearAllMocks())

  it('offers nothing until users/me answers, then what it answered', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockMe.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result } = await renderHook(() => useServerSwitches())
    expect(result.current).toEqual(OFF)

    answer({ data: { self_deletion: true{% if cookiecutter.oauth_provider != "excluded" %}, applications_on: false{% endif %} } })

    await waitFor(() => expect(result.current).toEqual({ ...OFF, selfDeletion: true }))
    expect(mockMe).toHaveBeenCalledTimes(1)
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  it('lists the apps let in while the server lets them in', async () => {
    mockMe.mockResolvedValue({ data: { self_deletion: false, applications_on: true } })
    const { result } = await renderHook(() => useServerSwitches())
    await waitFor(() => expect(result.current).toEqual({ ...OFF, applicationsOn: true }))
  })
{%- endif %}

  it.each([
    ['a failed answer', () => mockMe.mockResolvedValue({ data: undefined })],
    ['no answer at all', () => mockMe.mockRejectedValue(new Error('offline'))],
  ])('offers nothing after %s', async (_, answer) => {
    answer()
    const { result } = await renderHook(() => useServerSwitches())
    await waitFor(() => expect(mockMe).toHaveBeenCalled())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(result.current).toEqual(OFF)
  })

  it('keeps what it has once unmounted before the answer', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockMe.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { result, unmount } = await renderHook(() => useServerSwitches())
    await unmount()
    answer({ data: { self_deletion: true{% if cookiecutter.oauth_provider != "excluded" %}, applications_on: true{% endif %} } })
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(result.current).toEqual(OFF)
  })
})
