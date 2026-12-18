import { legalDocumentsAreOn, legalUrl, useLegalDocuments } from '@/lib/legalDocuments'

import { renderHook, waitFor } from '@testing-library/react-native'

jest.unmock('@/lib/legalDocuments')

const mockLegalDocuments = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ legalDocuments: mockLegalDocuments }) }))

const DOCUMENTS = [{ key: 'terms-of-service', title: 'Terms of Service', discloses_storage: false }]
const GENERATED_ON = {{ 'true' if cookiecutter.legal_documents != 'none' and cookiecutter.legal_documents_enabled == 'on' else 'false' }}
const BEFORE = process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED

describe('legalDocuments', () => {
  beforeEach(() => {
    mockLegalDocuments.mockReset()
    process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = 'true'
  })
  afterAll(() => {
    process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = BEFORE
  })

  it("lists the backend's documents in the language asked for, once they arrive", async () => {
    mockLegalDocuments.mockResolvedValue({ data: DOCUMENTS })
    const { result } = await renderHook(() => useLegalDocuments('tr'))

    await waitFor(() => expect(result.current).toEqual(DOCUMENTS))
    expect(mockLegalDocuments).toHaveBeenCalledWith('tr')
  })

  it('lists none when the backend gives no answer', async () => {
    mockLegalDocuments.mockResolvedValue({ data: undefined })
    const { result } = await renderHook(() => useLegalDocuments('en'))

    await waitFor(() => expect(mockLegalDocuments).toHaveBeenCalled())
    expect(result.current).toEqual([])
  })

  it('asks again, in the new language, when the language changes', async () => {
    mockLegalDocuments.mockResolvedValue({ data: DOCUMENTS })
    const { rerender } = await renderHook(({ language }: { language: string }) => useLegalDocuments(language), {
      initialProps: { language: 'en' },
    })
    await rerender({ language: 'tr' })

    await waitFor(() => expect(mockLegalDocuments.mock.calls).toEqual([['en'], ['tr']]))
  })

  it('asks nothing while EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED is off, and follows the generated answer while unset', async () => {
    process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = 'false'
    const { result } = await renderHook(() => useLegalDocuments('en'))

    expect(result.current).toEqual([])
    expect(mockLegalDocuments).not.toHaveBeenCalled()
    expect(legalDocumentsAreOn()).toBe(false)
    delete process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED
    expect(legalDocumentsAreOn()).toBe(GENERATED_ON)
  })

  it("points at the document's page on the web app", () => {
    process.env.EXPO_PUBLIC_AUTH_ORIGIN = 'http://auth.example.test'
    expect(legalUrl('terms-of-service')).toBe('http://example.test/docs/legal/terms-of-service')
  })
})
