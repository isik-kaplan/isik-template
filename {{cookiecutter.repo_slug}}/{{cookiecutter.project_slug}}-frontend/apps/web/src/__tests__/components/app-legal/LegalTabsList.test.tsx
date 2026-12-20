import { LegalTabsList } from '@/components/app-legal/LegalTabsList'

import { LEGAL_DOCUMENTS as DOCUMENTS } from '@/__tests__/support/legalDocumentList'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.fn()
let pathname = '/docs/legal/terms-of-service'
vi.mock('next/navigation', () => ({ usePathname: () => pathname, useRouter: () => ({ push }) }))

describe('LegalTabsList', () => {
  beforeEach(() => {
    push.mockClear()
    pathname = '/docs/legal/terms-of-service'
  })

  it('is a labelled tab strip with one tab per document, in order, then the storage list', () => {
    render(<LegalTabsList documents={DOCUMENTS} />)

    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent)
    expect(tabs).toEqual(['Terms of Service', 'Privacy Policy', 'Cookies and Storage'])
    expect(screen.getByRole('tablist', { name: 'Legal documents' })).toBeTruthy()
  })

  it("selects the current page's document", () => {
    pathname = '/docs/legal/privacy-policy'
    render(<LegalTabsList documents={DOCUMENTS} />)

    expect(screen.getByRole('tab', { name: 'Privacy Policy' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tab', { name: 'Terms of Service' }).getAttribute('aria-selected')).toBe('false')
  })

  it.each(['/docs/legal/privacy-policy/latest', '/docs/legal/privacy-policy/v2'])(
    "selects the document on one of its versions' pages, %s",
    (path) => {
      pathname = path
      render(<LegalTabsList documents={DOCUMENTS} />)

      expect(screen.getByRole('tab', { name: 'Privacy Policy' }).getAttribute('aria-selected')).toBe('true')
    }
  )

  it('selects nothing on a path that only shares a prefix with a document', () => {
    pathname = '/docs/legal/privacy-policy-old'
    render(<LegalTabsList documents={DOCUMENTS} />)

    for (const tab of screen.getAllByRole('tab')) expect(tab.getAttribute('aria-selected')).toBe('false')
  })

  it('selects the storage tab on its page', () => {
    pathname = '/docs/storage'
    render(<LegalTabsList documents={DOCUMENTS} />)

    expect(screen.getByRole('tab', { name: 'Cookies and Storage' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tab', { name: 'Privacy Policy' }).getAttribute('aria-selected')).toBe('false')
  })

  it('opens the storage list from its tab', async () => {
    const user = userEvent.setup()
    render(<LegalTabsList documents={DOCUMENTS} />)

    await user.click(screen.getByRole('tab', { name: 'Cookies and Storage' }))

    expect(push).toHaveBeenCalledWith('/docs/storage')
  })

  it("navigates to a document's page when its tab is chosen", async () => {
    const user = userEvent.setup()
    render(<LegalTabsList documents={DOCUMENTS} />)

    await user.click(screen.getByRole('tab', { name: 'Privacy Policy' }))

    expect(push).toHaveBeenCalledWith('/docs/legal/privacy-policy')
  })
})
