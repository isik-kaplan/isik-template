import { offerLanguages } from '@/lib/i18n'
import { askOfferedLanguages, useOfferedLanguages } from '@/lib/offeredLanguages'

import { renderHook, waitFor } from '@testing-library/react-native'

const mockLanguages = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ languages: mockLanguages }) }))
jest.mock('@/lib/i18n', () => ({ offerLanguages: jest.fn() }))

describe('askOfferedLanguages', () => {
  beforeEach(() => jest.clearAllMocks())

  it('offers what the server offers', async () => {
    mockLanguages.mockResolvedValue({ data: { offered: ['en', 'tr'], default: 'en' } })

    await askOfferedLanguages()

    expect(offerLanguages).toHaveBeenCalledWith(['en', 'tr'])
  })

  it.each([
    ['answers with no data', () => mockLanguages.mockResolvedValue({ data: undefined })],
    ['answers with no list', () => mockLanguages.mockResolvedValue({ data: {} })],
    ['cannot be reached', () => mockLanguages.mockRejectedValue(new Error('offline'))],
  ])('leaves every shipped language when the server %s', async (_, answer) => {
    answer()

    await askOfferedLanguages()

    expect(offerLanguages).not.toHaveBeenCalled()
  })

  it('is asked once as the app starts, not on every render', async () => {
    mockLanguages.mockResolvedValue({ data: { offered: ['en'], default: 'en' } })
    const { rerender } = await renderHook(() => useOfferedLanguages())
    await rerender({})

    await waitFor(() => expect(offerLanguages).toHaveBeenCalledWith(['en']))
    expect(mockLanguages).toHaveBeenCalledTimes(1)
  })
})
