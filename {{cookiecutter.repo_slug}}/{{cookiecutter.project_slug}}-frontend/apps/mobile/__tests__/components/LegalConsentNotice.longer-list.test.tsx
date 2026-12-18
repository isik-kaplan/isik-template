import { LegalConsentNotice } from '@/components'

import { render, screen } from '@testing-library/react-native'

// More documents than a bake declares, which only reaches the final separator.
jest.mock('@/lib/legalDocuments', () => ({
  useLegalDocuments: () => [
    { key: 'a', title: 'A', discloses_storage: false },
    { key: 'b', title: 'B', discloses_storage: false },
    { key: 'c', title: 'C', discloses_storage: true },
  ],
  legalUrl: (slug: string) => slug,
}))

function text(node: unknown): string {
  if (typeof node === 'string') return node
  if (Array.isArray(node)) return node.map(text).join('')
  const children = (node as { children?: unknown } | null)?.children
  return children ? text(children) : ''
}

describe('LegalConsentNotice with more than two documents', () => {
  it('separates the list with commas, keeping the final separator for the last pair', async () => {
    await render(<LegalConsentNotice />)

    expect(text(screen.getByTestId('legal-consent-notice').toJSON())).toBe(
      'By continuing, you agree to the A, B and C.'
    )
  })
})
