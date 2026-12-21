import { LegalConsentNotice } from '@/components'

import { inTheDark } from '@/jest/inTheDark'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen } from '@testing-library/react-native'
import { Linking } from 'react-native'

function text(node: unknown): string {
  if (typeof node === 'string') return node
  if (Array.isArray(node)) return node.map(text).join('')
  const children = (node as { children?: unknown } | null)?.children
  return children ? text(children) : ''
}

describe('LegalConsentNotice', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_AUTH_ORIGIN = 'https://auth.example.test'
  })

  it('says continuing is agreeing, as one sentence with the documents listed in order', async () => {
    await render(<LegalConsentNotice />)

    expect(text(screen.getByTestId('legal-consent-notice').toJSON())).toBe(
      'By continuing, you agree to the Terms of Service and Privacy Policy.'
    )
  })

  it("opens each document's page on the web app when its link is pressed", async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await render(<LegalConsentNotice />)

    await fireEvent.press(screen.getByTestId('legal-link-privacy-policy'))
    await fireEvent.press(screen.getByTestId('legal-link-terms-of-service'))

    expect(openURL.mock.calls).toEqual([
      ['https://example.test/docs/legal/privacy-policy'],
      ['https://example.test/docs/legal/terms-of-service'],
    ])
  })

  it('marks each document as a link for assistive technology', async () => {
    await render(<LegalConsentNotice />)

    expect(screen.getByTestId('legal-link-terms-of-service').props.accessibilityRole).toBe('link')
  })

  it('draws the notice small and muted in the theme, and the links underlined', async () => {
    await render(<LegalConsentNotice />, inTheDark)

    expect(screen.getByTestId('legal-consent-notice').props.style).toEqual(look.notice(themeOf('dark')))
    expect(screen.getByTestId('legal-link-privacy-policy').props.style).toEqual(look.link())
  })
})
