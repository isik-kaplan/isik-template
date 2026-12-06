import { LegalConsentNotice } from '@/components'

import { render, screen } from '@testing-library/react-native'

// A bake that chose no documents: nothing to agree to.
jest.mock('@/lib/legalDocuments', () => ({
  LEGAL_SLUGS: [],
  legalTitles: () => ({}),
  legalUrl: (slug: string) => slug,
}))

describe('LegalConsentNotice with no documents', () => {
  it('says nothing', async () => {
    await render(<LegalConsentNotice />)

    expect(screen.queryByTestId('legal-consent-notice')).toBeNull()
  })
})
