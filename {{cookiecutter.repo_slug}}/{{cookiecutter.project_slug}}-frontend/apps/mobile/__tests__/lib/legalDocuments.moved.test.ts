import { legalUrl } from '@/lib/legalDocuments'

// A bake told the terms live somewhere other than /legal/terms-of-service.
jest.mock('web/src/legal/documents.json', () => ({ documents: [{ slug: 'terms-of-service', path: '/terms' }] }))

describe('legalUrl for a moved document', () => {
  it('points at wherever the bake was told it lives', () => {
    process.env.EXPO_PUBLIC_AUTH_ORIGIN = 'http://auth.example.test'

    expect(legalUrl('terms-of-service')).toBe('http://example.test/terms')
  })
})
