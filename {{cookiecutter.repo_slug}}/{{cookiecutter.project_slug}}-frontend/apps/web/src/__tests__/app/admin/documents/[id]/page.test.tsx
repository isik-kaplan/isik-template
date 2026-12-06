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
vi.mock('@/components/app/PageShell', async () => ({ PageShell: (await import('../../shell')).TestPageShell }))
vi.mock('@/components/app-admin/LegalVersionEditor', () => ({
  LegalVersionEditor: (props: { etag: string; texts: unknown; languages: string[]; mayManage: boolean }) => (
    <p data-testid="editor">{JSON.stringify(props)}</p>
  ),
}))
const me = vi.fn()
const legalDocumentVersion = vi.fn()
const legalDocumentText = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me, legalDocumentVersion, legalDocumentText }) }))

const read = (data: unknown, etag: string) => ({ data, response: new Response(null, { headers: { ETag: etag } }) })
const VERSION = {
  id: 'v2',
  document: 'terms-of-service',
  number: 2,
  status: 'draft',
  texts: [{ id: 't1', language: 'en' }],
}
const page = () => DocumentVersionPage({ params: Promise.resolve({ id: 'v2' }) })

describe('DocumentVersionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: ['legal:manage:document'] } })
    legalDocumentVersion.mockResolvedValue(read(VERSION, '"v2-1"'))
    legalDocumentText.mockResolvedValue(read({ id: 't1', language: 'en' }, '"t1-1"'))
  })

  it('opens the version under its document and number, each text with its own version tag', async () => {
    render(await page())

    expect(legalDocumentVersion).toHaveBeenCalledWith('v2')
    expect(legalDocumentText).toHaveBeenCalledWith('t1')
    expect(screen.getByRole('heading').textContent).toBe('Terms of Service · Version 2')
    expect(screen.getByRole('link', { name: 'All legal documents' }).getAttribute('href')).toBe('/documents')
    expect(JSON.parse(screen.getByTestId('editor').textContent!)).toMatchObject({
      etag: '"v2-1"',
      texts: [{ text: { id: 't1', language: 'en' }, etag: '"t1-1"' }],
      languages: [...languages],
      mayManage: true,
    })
  })

  it('lets nobody change a published version, nor staff without the permission a draft', async () => {
    legalDocumentVersion.mockResolvedValue(read({ ...VERSION, status: 'published' }, '"v2-2"'))
    const { unmount } = render(await page())
    expect(JSON.parse(screen.getByTestId('editor').textContent!).mayManage).toBe(false)
    unmount()

    legalDocumentVersion.mockResolvedValue(read(VERSION, '"v2-1"'))
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    render(await page())
    expect(JSON.parse(screen.getByTestId('editor').textContent!).mayManage).toBe(false)
  })

  it('is not found for a version that is gone, of a document the web app no longer lists, or for an outsider', async () => {
    legalDocumentVersion.mockResolvedValue(read(undefined, ''))
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    legalDocumentVersion.mockResolvedValue(read({ ...VERSION, document: 'retired' }, '"v2-1"'))
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    legalDocumentVersion.mockResolvedValue(read(VERSION, '"v2-1"'))
    me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [] } })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(legalDocumentVersion).toHaveBeenCalledTimes(2)
    me.mockResolvedValue({ data: undefined })
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
