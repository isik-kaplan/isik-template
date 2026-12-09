import { LEGAL_SLUGS, legalTitles, legalUrl } from '@/lib/legalDocuments'

import type { TFunction } from 'i18next'
import definition from 'web/src/legal/documents.json'

const GENERATED_ON = {{ 'true' if cookiecutter.legal_documents != 'none' and cookiecutter.legal_documents_enabled == 'on' else 'false' }}

const echoKeys = ((key: string) => key) as unknown as TFunction

describe('legalDocuments', () => {
  it("lists the web app's documents, in its order", () => {
    expect(LEGAL_SLUGS).toEqual(definition.documents.map(({ slug }) => slug))
  })

  it('titles exactly the documents the definition names', () => {
    expect(legalTitles(echoKeys)).toEqual({
      'terms-of-service': 'termsOfServiceTitle',
      'privacy-policy': 'privacyPolicyTitle',
    })
    expect(Object.keys(legalTitles(echoKeys)).sort()).toEqual([...LEGAL_SLUGS].sort())
  })

  it("points at the document's page on the web app", () => {
    process.env.EXPO_PUBLIC_AUTH_ORIGIN = 'http://auth.example.test'
    expect(legalUrl('terms-of-service')).toBe('http://example.test/docs/legal/terms-of-service')
  })

  it('lists none while EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED is off, and the answer given at generation while unset', () => {
    const slugs = (enabled: string | undefined) => {
      const before = process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED
      if (enabled === undefined) delete process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED
      else process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = enabled
      let found: readonly string[] = []
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        found = (require('@/lib/legalDocuments') as typeof import('@/lib/legalDocuments')).LEGAL_SLUGS
      })
      process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = before
      return found
    }

    expect(slugs('false')).toEqual([])
    expect(slugs('true')).toEqual(definition.documents.map(({ slug }) => slug))
    // Unset, whatever this project was generated with.
    expect(slugs(undefined)).toEqual(GENERATED_ON ? definition.documents.map(({ slug }) => slug) : [])
  })
})
