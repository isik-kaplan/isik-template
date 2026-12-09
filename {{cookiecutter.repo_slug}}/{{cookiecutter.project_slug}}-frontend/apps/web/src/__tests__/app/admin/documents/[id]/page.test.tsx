import DocumentVersionPage from '@/app/admin/documents/[id]/page'
import { languages } from '@/i18n/config'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
const CONFIG = vi.hoisted(() => ({ LEGAL_DOCUMENTS: { ENABLED: true }, DOMAIN: 'example.test' }))
vi.mock('@/config/public', () => ({ CONFIG }))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/LegalVersionEditor', () => ({
  LegalVersionEditor: (props: { etag: string; texts: unknown; languages: string[]; mayManage: boolean }) => (
    <p data-testid="editor">{JSON.stringify(props)}</p>
  ),
}))
const me = vi.fn()
const documentVersion = vi.fn()
const documentText = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, documentVersion, documentText }) }))

const read = (data: unknown, etag: string) => ({ data, response: new Response(null, { headers: { ETag: etag } }) })
const VERSION = {
  id: 'v2',
  document: 'terms-of-service',
  label: '2',
  requires_reacceptance: true,
  status: 'draft',
  texts: [{ id: 't1', language: 'en' }],
}
const page = () => DocumentVersionPage({ params: Promise.resolve({ id: 'v2' }) })

describe('DocumentVersionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: ['documents:manage:legal'] } })
    documentVersion.mockResolvedValue(read(VERSION, '"v2-1"'))
    documentText.mockResolvedValue(read({ id: 't1', language: 'en' }, '"t1-1"'))
  })

  it('opens the version under its document and label, each text with its own version tag', async () => {
    render(await page())

    expect(documentVersion).toHaveBeenCalledWith('v2')
    expect(documentText).toHaveBeenCalledWith('t1')
    expect(screen.getByRole('heading').textContent).toBe('Terms of Service · Version 2')
    expect(screen.getByRole('link', { name: 'All legal documents' }).getAttribute('href')).toBe('/documents')
    // Where it stands, beside its name; a draft is on no page of the site yet.
    expect(screen.getByText('Draft').className).toContain('border-border')
    expect(screen.queryByRole('link', { name: 'Open on the site' })).toBeNull()
    expect(JSON.parse(screen.getByTestId('editor').textContent!)).toMatchObject({
      etag: '"v2-1"',
      texts: [{ text: { id: 't1', language: 'en' }, etag: '"t1-1"' }],
      languages: [...languages],
      mayManage: true,
    })
  })

  it('lets nobody change a published version, nor staff without the permission a draft', async () => {
    documentVersion.mockResolvedValue(read({ ...VERSION, status: 'published' }, '"v2-2"'))
    const { unmount } = render(await page())
    expect(JSON.parse(screen.getByTestId('editor').textContent!).mayManage).toBe(false)
    expect(screen.getByText('Published').className).toContain('bg-secondary')
    // A published one opens at its own address on the site's host, in a tab of its own.
    const site = screen.getByRole('link', { name: 'Open on the site' })
    expect(site.getAttribute('href')).toBe('http://example.test/docs/legal/terms-of-service/v2')
    expect(site.getAttribute('target')).toBe('_blank')
    expect(site.getAttribute('rel')).toBe('noreferrer')
    // A small outlined button, not a primary one.
    expect(site.className).toContain('border-border')
    expect(site.className).toContain('h-8')
    unmount()

    documentVersion.mockResolvedValue(read(VERSION, '"v2-1"'))
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    render(await page())
    expect(JSON.parse(screen.getByTestId('editor').textContent!).mayManage).toBe(false)
  })

  it('is not found while the documents are switched off', async () => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = false

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
  })

  it('is not found when one of its texts could not be read, rather than opening it empty', async () => {
    documentVersion.mockResolvedValue(
      read({ ...VERSION, texts: [...VERSION.texts, { id: 't2', language: 'tr' }] }, '"v2-1"')
    )
    documentText.mockResolvedValueOnce(read({ id: 't1', language: 'en' }, '"t1-1"'))
    documentText.mockResolvedValueOnce(read(undefined, ''))

    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('is not found for a version that is gone, of a document the web app no longer lists, or for an outsider', async () => {
    documentVersion.mockResolvedValue(read(undefined, ''))
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    documentVersion.mockResolvedValue(read({ ...VERSION, document: 'retired' }, '"v2-1"'))
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    documentVersion.mockResolvedValue(read(VERSION, '"v2-1"'))
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(documentVersion).toHaveBeenCalledTimes(2)
    me.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
