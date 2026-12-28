import { looks } from '@/__tests__/support/looks'
import AttachmentPage from '@/app/admin/attachments/[id]/page'

import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test', ATTACHMENTS: { ENABLED: true } } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'admin.example.test' }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app-admin/AdminPage', async () => ({ AdminPage: (await import('../../shell')).TestAdminPage }))
vi.mock('@/components/app-admin/AttachmentDetailsForm', () => ({
  AttachmentDetailsForm: (props: { etag: string; name: string; alt: string; mayChange: boolean }) => (
    <p>
      details {props.name}/{props.alt} at {props.etag} {props.mayChange ? 'changing' : 'reading'}
    </p>
  ),
}))
vi.mock('@/components/app-admin/AttachmentLibraries', () => ({
  AttachmentLibraries: (props: { holding: string[]; libraries: { key: string }[]; mayChange: boolean }) => (
    <p>
      libraries {props.holding.join('/')} of{' '}
      {props.libraries.map((library) => library.key ?? String(library)).join('/')}{' '}
      {props.mayChange ? 'changing' : 'reading'}
    </p>
  ),
}))
vi.mock('@/components/app-admin/DeleteAttachmentButton', () => ({
  DeleteAttachmentButton: ({ etag }: { etag: string }) => <p>delete at {etag}</p>,
}))
const me = vi.fn()
const attachment = vi.fn()
const attachmentLibraries = vi.fn(async () => ({ data: [{ key: 'legal', label: 'Legal documents' }] }))
const attachmentHistory = vi.fn()
{%- if cookiecutter.legal_documents != "excluded" %}
const documentText = vi.fn(async () => ({ data: { version: 'v7' } }))
{%- endif %}
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({
    me,
    attachment,
    attachmentLibraries,
    attachmentHistory,{% if cookiecutter.legal_documents != "excluded" %}
    documentText,{% endif %}
  }),
}))

const read = (fields: object = {}) => ({
  data: {
    id: 'a1',
    name: 'logo.png',
    alt: 'The logo',
    content_type: 'image/png',
    size: 1536,
    libraries: ['legal'],
    unused_since: null,
    created_at: '2026-12-01T10:00:00Z',
    uses: [
      { model: 'documents.DocumentText', id: 't1', field: 'body' },
      { model: 'shop.Product', id: '9', field: 'picture' },
    ],
    ...fields,
  },
  response: new Response(null, { headers: { ETag: '"a1-1"' } }),
})
const page = () => AttachmentPage({ params: Promise.resolve({ id: 'a1' }) })
const MANAGER = { data: { is_staff: true, is_superuser: false, permissions: ['attachments:manage:attachment'] } }

describe('AttachmentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    me.mockResolvedValue(MANAGER)
    attachment.mockResolvedValue(read())
    attachmentHistory.mockResolvedValue({
      data: {
        results: [
          {
            event_id: 2,
            action: 'update',
            changes: { name: ['a.png', 'logo.png'], alt: ['', 'The logo'] },
            event_created_at: '2026-12-02T10:00:00Z',
          },
          { event_id: 3, action: 'delete', changes: {}, event_created_at: '2026-12-03T10:00:00Z' },
          { event_id: 1, action: 'insert', changes: null, event_created_at: '2026-12-01T10:00:00Z' },
          { event_id: 0, action: 'unknown', changes: {}, event_created_at: '2026-12-01T09:00:00Z' },
        ],
      },
    })
  })

  it('shows the file, its details, its libraries, what shows it and what happened to it', async () => {
    render(await page())
    const uses = within(screen.getByRole('region', { name: "Where it's shown" })).getAllByRole('row')
    expect(uses.slice(1).map((row) => row.lastElementChild!.textContent)).toEqual(['body', 'picture'])
    expect(looks("Where it's shown")).toMatchInlineSnapshot(`
      [
{%- if cookiecutter.legal_documents != "excluded" %}
        "Shown by |  |  | font-medium hover:underline",
{%- else %}
        "Shown by |  |  | font-mono text-2xs",
{%- endif %}
        "Field |  | font-mono text-2xs | ",
      ]
    `)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('logo.png')
    expect(screen.getByRole('link', { name: 'All attachments' }).getAttribute('href')).toBe('/attachments')
    const preview = screen.getByRole('img', { name: 'The logo' })
    expect(preview.getAttribute('src')).toBe('http://api.example.test/v0/attachments/a1/file/')
    expect(screen.getByText('details logo.png/The logo at "a1-1" changing')).toBeTruthy()
    expect(screen.getByText('libraries legal of legal changing')).toBeTruthy()
{%- if cookiecutter.legal_documents != "excluded" %}
    // A document's text leads to its version; anything else is named as it is.
    expect(documentText).toHaveBeenCalledWith('t1')
    expect(screen.getByRole('link', { name: "A legal document's text" }).getAttribute('href')).toBe('/documents/v7')
{%- else %}
    // There are no documents here: every use is named as it is.
    expect(screen.getByText('documents.DocumentText t1')).toBeTruthy()
{%- endif %}
    expect(screen.getByText('shop.Product 9')).toBeTruthy()
    const history = screen.getByRole('region', { name: 'History' })
    expect(
      within(history)
        .getAllByRole('row')
        .map((row) => row.textContent)
    ).toEqual([
      'Changedname, altDec 2, 2026, 10:00 AM',
      'DeletedDec 3, 2026, 10:00 AM',
      'UploadedDec 1, 2026, 10:00 AM',
      'unknownDec 1, 2026, 9:00 AM',
    ])
    const shown = screen.getByRole('region', { name: "Where it's shown" })
    expect(
      within(shown)
        .getAllByRole('columnheader')
        .map((header) => header.textContent)
    ).toEqual(['Shown by', 'Field'])
    const detail = (value: string) => screen.getByText(value, { selector: 'span' }).parentElement?.textContent
    expect(detail('image/png')).toBe('Typeimage/png')
    expect(detail('1.5 kB')).toBe('Size1.5 kB')
    expect(detail('Dec 1, 2026, 10:00 AM')).toBe('UploadedDec 1, 2026, 10:00 AM')
    expect(detail('In use')).toBe('UseIn use')
    // Something shows it, so there's no deleting it.
    expect(screen.queryByText(/delete at/)).toBeNull()
  })

  it('offers deleting a file nothing shows, against the version read', async () => {
    attachment.mockResolvedValue(read({ unused_since: '2026-12-03T10:00:00Z', uses: undefined }))

    render(await page())

    expect(screen.getByText('delete at "a1-1"')).toBeTruthy()
    expect(screen.getByText('Unused since Dec 3, 2026, 10:00 AM')).toBeTruthy()
    expect(screen.getByText('Nothing shows it.')).toBeTruthy()
  })

  it('shows staff without the permission the file to read alone, and no preview of what is no picture', async () => {
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: false, permissions: [] } })
    attachment.mockResolvedValue(
      read({ content_type: 'application/pdf', unused_since: '2026-12-03T10:00:00Z', uses: [] })
    )
    attachmentLibraries.mockResolvedValueOnce({ data: undefined } as never)
    attachmentHistory.mockResolvedValue({ data: undefined })
{%- if cookiecutter.legal_documents != "excluded" %}
    documentText.mockResolvedValue({ data: undefined } as never)
{%- endif %}

    render(await page())

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('details logo.png/The logo at "a1-1" reading')).toBeTruthy()
    expect(screen.getByText('libraries legal of reading')).toBeTruthy()
    expect(screen.queryByText(/delete at/)).toBeNull()
    expect(screen.getByText('No changes recorded.')).toBeTruthy()
  })

{%- if cookiecutter.legal_documents != "excluded" %}

  it('names a text whose version could not be read as it is', async () => {
    documentText.mockResolvedValue({ data: undefined } as never)

    render(await page())

    expect(screen.getByText('documents.DocumentText t1')).toBeTruthy()
  })
{%- endif %}

  it.each([
    ['nobody asking', { data: undefined }, read()],
    ['somebody not staff', { data: { is_staff: false, is_superuser: false, permissions: [] } }, read()],
    ['a file that is gone', MANAGER, { data: undefined, response: new Response() }],
  ])('is not found for %s', async (_case, asking, answer) => {
    me.mockResolvedValue(asking)
    attachment.mockResolvedValue(answer)
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
