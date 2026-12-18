import { useLegalDocuments } from '@/lib/legalDocuments'

import { renderHook, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

jest.unmock('@/lib/legalDocuments')

const mockAsked = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ legalDocuments: mockAsked }) }))

const DOCUMENT = fc.record({
  key: fc.stringMatching(/^[a-z][a-z-]{0,12}$/),
  title: fc.string(),
  discloses_storage: fc.boolean(),
})

describe('the legal documents', () => {
  const before = process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED
  afterAll(() => {
    process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = before
  })

  it("are the backend's answer while they are on, none while off, and none when it can't say", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.boolean(),
        fc.option(fc.array(DOCUMENT, { maxLength: 4 }), { nil: undefined }),
        fc.constantFrom('en', 'tr'),
        async (on, answer, language) => {
          mockAsked.mockReset().mockResolvedValue({ data: answer })
          process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = String(on)
          const { result, unmount } = await renderHook(() => useLegalDocuments(language))

          if (on) await waitFor(() => expect(mockAsked).toHaveBeenCalledWith(language))
          await waitFor(() => expect(result.current).toEqual(on ? (answer ?? []) : []))
          expect(mockAsked).toHaveBeenCalledTimes(on ? 1 : 0)
          await unmount()
        }
      ),
      // Off, and an answer that never came, pinned: each is one draw in many.
      {
        examples: [
          [false, undefined, 'en'],
          [true, undefined, 'en'],
        ],
      }
    )
  })
})
