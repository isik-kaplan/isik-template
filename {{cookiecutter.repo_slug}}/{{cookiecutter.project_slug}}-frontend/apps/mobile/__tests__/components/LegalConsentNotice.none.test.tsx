import { LegalConsentNotice } from '@/components'

import { render, screen } from '@testing-library/react-native'

// None declared, or none answered yet: nothing to agree to.
jest.mock('@/lib/legalDocuments', () => ({
  useLegalDocuments: () => [],
  legalUrl: (slug: string) => slug,
}))

describe('LegalConsentNotice with no documents', () => {
  it('says nothing', async () => {
    await render(<LegalConsentNotice />)

    expect(screen.queryByTestId('legal-consent-notice')).toBeNull()
  })
})
