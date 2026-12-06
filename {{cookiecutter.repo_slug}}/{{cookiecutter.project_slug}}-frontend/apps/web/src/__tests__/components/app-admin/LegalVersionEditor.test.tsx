import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'

import { apiOrigin } from '@/lib/apiOrigin'
import { attachmentUrl } from '@/lib/attachmentUrls'

import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }))
// The editor itself is RichTextEditor's to test: here, a stand-in that changes the document and uploads on a click.
let uploaded: { id: string; url: string } | null | undefined
vi.mock('@/components/app/RichTextEditor', () => ({
  RichTextEditor: ({
    label,
    content,
    editable,
    onChange,
    uploadImage,
  }: {
    label: string
    content: unknown
    editable: boolean
    onChange: (doc: unknown) => void
    uploadImage?: (file: File) => Promise<{ id: string; url: string } | null>
  }) => (
    <div>
      <p data-testid={label}>{JSON.stringify(content)}</p>
      {editable && <button onClick={() => onChange({ type: 'doc', content: [] })}>change {label}</button>}
      {uploadImage && (
        <button onClick={async () => (uploaded = await uploadImage(new File(['x'], 'x.png', { type: 'image/png' })))}>
          upload {label}
        </button>
      )}
    </div>
  ),
}))

type Props = Parameters<typeof LegalVersionEditor>[0]
const VERSION = {
  id: 'v1',
  document: 'terms-of-service',
  number: 2,
  note: 'Clearer',
  status: 'draft',
  effective_at: null,
  texts: [{ id: 't1', language: 'en' }],
} as unknown as Props['version']
const EN = {
  id: 't1',
  version: 'v1',
  language: 'en',
  body: { format: 'tiptap', doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
}
const TEXTS = [{ text: EN, etag: '"t1-1"' }] as unknown as Props['texts']

function editor(props: Partial<Props> = {}) {
  return render(
    <LegalVersionEditor version={VERSION} etag='"v1-1"' texts={TEXTS} languages={['en', 'tr']} mayManage {...props} />
  )
}

function answering(body: object = {}, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  globalThis.fetch = fetchMock
  return fetchMock
}

async function sent(fetchMock: ReturnType<typeof vi.fn>) {
  const request = fetchMock.mock.calls[0][0] as Request
  return {
    method: request.method,
    path: new URL(request.url).pathname,
    ifMatch: request.headers.get('If-Match'),
    body: request.body ? await request.clone().text() : null,
  }
}

describe('LegalVersionEditor', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    uploaded = undefined
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('opens each language on its saved text, or on an empty document where it has none', () => {
    editor()

    expect(screen.getByTestId('Text in en').textContent).toBe(JSON.stringify(EN.body.doc))
    expect(screen.getByTestId('Text in tr').textContent).toBe(
      JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })
    )
  })

  it("saves a language's text against the version it was opened on", async () => {
    const fetchMock = answering()
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'change Text in en' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])

    expect(await sent(fetchMock)).toEqual({
      method: 'PATCH',
      path: '/v0/legal-document-texts/t1/',
      ifMatch: '"t1-1"',
      body: JSON.stringify({ body: { format: 'tiptap', doc: { type: 'doc', content: [] } } }),
    })
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(refresh).toHaveBeenCalled()
  })

  it('starts the text of a language the version has none in', async () => {
    const fetchMock = answering({}, 201)
    editor()

    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[2])

    const request = await sent(fetchMock)
    expect([request.method, request.path]).toEqual(['POST', '/v0/legal-document-texts/'])
    expect(JSON.parse(request.body!)).toEqual({
      version: 'v1',
      language: 'tr',
      body: { format: 'tiptap', doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('reads pasted Markdown into a text, once there is some', async () => {
    const fetchMock = answering()
    editor()
    const read = screen.getAllByRole('button', { name: 'Read Markdown' })[0]
    expect(read.hasAttribute('disabled')).toBe(true)

    fireEvent.change(screen.getByLabelText('Or read Markdown into the en text'), { target: { value: '# Terms' } })
    await userEvent.click(read)

    expect(JSON.parse((await sent(fetchMock)).body!)).toEqual({ markdown: '# Terms' })
  })

  it('saves what changed and when it comes into force, as an instant', async () => {
    const fetchMock = answering()
    editor()

    fireEvent.change(screen.getByLabelText('What changed'), { target: { value: 'Shorter' } })
    fireEvent.change(screen.getByLabelText(/In force from/), { target: { value: '2026-05-01T09:30' } })
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])

    const request = await sent(fetchMock)
    expect([request.method, request.path, request.ifMatch]).toEqual([
      'PATCH',
      '/v0/legal-document-versions/v1/',
      '"v1-1"',
    ])
    expect(JSON.parse(request.body!)).toEqual({
      note: 'Shorter',
      effective_at: new Date('2026-05-01T09:30').toISOString(),
    })
  })

  it('shows a date already set in the local zone, and saves a cleared one as none', async () => {
    const fetchMock = answering()
    editor({
      version: { ...VERSION, effective_at: '2026-05-01T09:30:00.000Z', note: null } as unknown as Props['version'],
    })
    const date = screen.getByLabelText(/In force from/) as HTMLInputElement
    const local = new Date('2026-05-01T09:30:00.000Z')
    expect(new Date(date.value).getTime()).toBe(local.getTime() - (local.getTime() % 60000))
    expect((screen.getByLabelText('What changed') as HTMLInputElement).value).toBe('')

    fireEvent.change(date, { target: { value: '' } })
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])

    expect(JSON.parse((await sent(fetchMock)).body!)).toEqual({ note: '', effective_at: null })
  })

  it('publishes the draft', async () => {
    const fetchMock = answering()
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    const request = await sent(fetchMock)
    expect([request.method, request.path, request.ifMatch]).toEqual([
      'POST',
      '/v0/legal-document-versions/v1/publish/',
      '"v1-1"',
    ])
    expect(toast.success).toHaveBeenCalledWith('Published.')
    expect(refresh).toHaveBeenCalled()
  })

  it("names each language's section and heading, and opens the Markdown box and the date empty", () => {
    editor()

    expect(screen.getByRole('region', { name: 'Text in tr' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Text in en' })).toBeTruthy()
    expect((screen.getByLabelText('Or read Markdown into the en text') as HTMLTextAreaElement).value).toBe('')
    expect((screen.getByLabelText(/In force from/) as HTMLInputElement).value).toBe('')
  })

  it('shows a date in the zone of whoever reads it', () => {
    editor({ version: { ...VERSION, effective_at: '2026-05-01T09:30:00.000Z' } as unknown as Props['version'] })

    const local = new Date('2026-05-01T09:30:00.000Z')
    const two = (n: number) => String(n).padStart(2, '0')
    expect((screen.getByLabelText(/In force from/) as HTMLInputElement).value).toBe(
      `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}T${two(local.getHours())}:${two(local.getMinutes())}`
    )
  })

  it('reads no Markdown that is only blank', () => {
    editor()

    fireEvent.change(screen.getByLabelText('Or read Markdown into the en text'), { target: { value: '   ' } })

    expect(screen.getAllByRole('button', { name: 'Read Markdown' })[0].hasAttribute('disabled')).toBe(true)
  })

  it.each([
    ['Save', 1, "It couldn't be saved."],
    ['Publish', 0, "It couldn't be published."],
    ['Delete draft', 0, "The draft couldn't be deleted."],
  ])('says so in its own words when %s fails with nothing said', async (name, index, message) => {
    answering({}, 500)
    editor()

    await userEvent.click(screen.getAllByRole('button', { name })[index])

    expect(toast.error).toHaveBeenCalledWith(message)
  })

  it.each([
    ['Save', 1],
    ['Publish', 0],
    ['Delete draft', 0],
  ])('reads the page again when %s finds it changed since', async (name, index) => {
    answering({ detail: 'stale', current: {} }, 412)
    editor()

    await userEvent.click(screen.getAllByRole('button', { name })[index])

    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('says a deleted draft is gone', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 204 }))
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'Delete draft' }))

    expect(toast.success).toHaveBeenCalledWith('Draft deleted.')
    expect(screen.getByRole('button', { name: 'Delete draft' }).hasAttribute('disabled')).toBe(true)
  })

  it('has nothing to publish before any text is saved', () => {
    editor({ texts: [] })

    expect(screen.getByRole('button', { name: 'Publish' }).hasAttribute('disabled')).toBe(true)
  })

  it('deletes the draft against the version shown, and goes back to the list', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'Delete draft' }))

    const request = await sent(fetchMock)
    expect([request.method, request.path, request.ifMatch]).toEqual([
      'DELETE',
      '/v0/legal-document-versions/v1/',
      '"v1-1"',
    ])
    expect(push).toHaveBeenCalledWith('/documents')
  })

  it('uploads an image and hands the editor its id and where it is served', async () => {
    answering({ id: 'a1' }, 201)
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'upload Text in en' }))

    expect(uploaded).toEqual({ id: 'a1', url: attachmentUrl(apiOrigin(), 'a1') })
  })

  it('hands the editor nothing when the upload is refused', async () => {
    answering({}, 400)
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'upload Text in en' }))

    expect(uploaded).toBeNull()
  })

  it('shows a published version, or one the reader may not change, with nothing to do to it', () => {
    editor({ mayManage: false })

    expect(screen.queryAllByRole('button')).toEqual([])
    expect(screen.queryByLabelText(/Or read Markdown/)).toBeNull()
    expect(screen.getByLabelText('What changed').hasAttribute('disabled')).toBe(true)
    expect(screen.getByLabelText(/In force from/).hasAttribute('disabled')).toBe(true)
  })
})
