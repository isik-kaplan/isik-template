import { SiteFooter } from '@/components/app-legal/SiteFooter'

{% if cookiecutter.legal_documents != "excluded" -%}
import { LEGAL_DOCUMENTS as DOCUMENTS } from '@/__tests__/support/legalDocumentList'

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
{%- else -%}
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
{%- endif %}

const pathname = vi.hoisted(() => ({ current: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))

describe('SiteFooter', () => {
{%- if cookiecutter.legal_documents == "excluded" %}
  it('discloses the cookies in one line, linking to their own page', () => {
    render(<SiteFooter />)

    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getByRole('contentinfo').textContent).toContain(
      'This site uses only the cookies and storage it needs to sign you in and remember your choices. Cookies'
    )
    expect(screen.getByRole('link', { name: 'Cookies and Storage' }).getAttribute('href')).toBe('/docs/storage')
    expect(screen.getByRole('link', { name: "What's new" }).getAttribute('href')).toBe('/docs/whats-new')
  })
{%- else %}
  it('links every legal document from a labelled navigation list', () => {
    render(<SiteFooter documents={DOCUMENTS} />)

    const nav = screen.getByRole('navigation', { name: 'Legal' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Terms of Service', '/docs/legal/terms-of-service'],
      ['Privacy Policy', '/docs/legal/privacy-policy'],
    ])
  })

  it('discloses the cookies in one line, linking to their own page', () => {
    render(<SiteFooter documents={DOCUMENTS} />)

    expect(screen.getByRole('contentinfo').textContent).toContain(
      'This site uses only the cookies and storage it needs to sign you in and remember your choices. Cookies'
    )
    expect(screen.getByRole('link', { name: 'Cookies and Storage' }).getAttribute('href')).toBe('/docs/storage')
    expect(screen.getByRole('link', { name: "What's new" }).getAttribute('href')).toBe('/docs/whats-new')
  })
{%- endif %}

  it.each(['/profile', '/profile/tokens', '/applications/new', '/webhooks'])(
    "is left out under the profile's shell, at %s",
    (path) => {
      pathname.current = path
      const { container } = render(<SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={DOCUMENTS}{% endif %} />)

      expect(container.innerHTML).toBe('')
      pathname.current = '/'
    }
  )

  it('stays on a page that only shares a prefix with one in the shell', () => {
    pathname.current = '/profiles'
    render(<SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={DOCUMENTS}{% endif %} />)

    expect(screen.getByRole('contentinfo')).toBeTruthy()
    pathname.current = '/'
  })
{%- if cookiecutter.legal_documents != "excluded" %}

  it("keeps the cookie line and What's new, with no documents, none chosen or switched off", () => {
    render(<SiteFooter documents={[]} />)

    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getByRole('link', { name: 'Cookies and Storage' }).getAttribute('href')).toBe('/docs/storage')
    expect(screen.getByRole('link', { name: "What's new" }).getAttribute('href')).toBe('/docs/whats-new')
  })

{%- endif %}
})
