import { SiteFooter } from '@/components/app-legal/SiteFooter'

{% if cookiecutter.legal_documents != "excluded" -%}
import { LEGAL_DOCUMENTS as DOCUMENTS } from '@/__tests__/support/legalDocumentList'
import { onCookieCard } from '@/lib/cookieCard'

import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
{%- else -%}
import { onCookieCard } from '@/lib/cookieCard'

import { fireEvent, render, screen } from '@testing-library/react'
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
  })
{%- endif %}

  it('opens the cookie card, but for on the page with the same choices', () => {
    const opened = vi.fn()
    const stop = onCookieCard(opened)
    const { unmount } = render(<SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={[]}{% endif %} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cookie choices' }))
    stop()
    expect(opened).toHaveBeenCalledOnce()
    unmount()

    pathname.current = '/docs/storage'
    render(<SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={[]}{% endif %} />)
    expect(screen.queryByRole('button')).toBeNull()
    pathname.current = '/'
  })

  it('says that visits are counted only for whoever agrees, where analytics asks', () => {
    render(<SiteFooter{% if cookiecutter.legal_documents != "excluded" %} documents={[]}{% endif %} asksConsent />)

    expect(screen.getByRole('contentinfo').textContent).toBe(
      'This site uses cookies and storage to sign you in and remember your choices, and to count visits only if you ' +
        'agree. Cookies and Storage · Cookie choices'
    )
  })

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

  it('keeps the cookie line with no documents, none chosen or switched off', () => {
    render(<SiteFooter documents={[]} />)

    expect(screen.queryByRole('navigation')).toBeNull()
    // What's new has its own place in the profile; the footer is the legal line alone.
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Cookies and Storage' }).getAttribute('href')).toBe('/docs/storage')
  })

{%- endif %}
})
