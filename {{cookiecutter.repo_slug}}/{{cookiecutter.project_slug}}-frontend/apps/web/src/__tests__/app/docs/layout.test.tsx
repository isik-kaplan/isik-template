import DocsLayout from '@/app/docs/layout'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
{%- if cookiecutter.legal_documents != "excluded" %}

vi.mock('@/config/public', () => ({ CONFIG: { LEGAL_DOCUMENTS: { ENABLED: true } } }))
{%- endif %}

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/docs/legal/privacy-policy',
  useRouter: () => ({ push: vi.fn() }),
}))

describe('DocsLayout', () => {
{%- if cookiecutter.legal_documents != "excluded" %}
  it('puts the document tabs above the page and a way home below it', async () => {
    render(await DocsLayout({ children: <p>document</p> }))

    expect(screen.getByRole('tablist', { name: 'Legal documents' })).toBeTruthy()
    expect(screen.getByRole('main').textContent).toContain('document')
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/')
  })

  it('shows no tabs with no documents, the storage list being the only page', async () => {
    vi.mocked(legalDocuments).mockResolvedValueOnce([])
    render(await DocsLayout({ children: <p>storage</p> }))

    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getByRole('main').textContent).toContain('storage')
  })
{%- else %}
  it('puts the page in the middle with a way home below it', async () => {
    render(await DocsLayout({ children: <p>storage</p> }))

    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getByRole('main').textContent).toContain('storage')
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/')
  })
{%- endif %}
})
