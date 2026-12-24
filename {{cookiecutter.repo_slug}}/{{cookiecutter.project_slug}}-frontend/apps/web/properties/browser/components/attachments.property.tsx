import { AttachmentDetailsForm } from '@/components/app-admin/AttachmentDetailsForm'
import { AttachmentLibraries } from '@/components/app-admin/AttachmentLibraries'
import { DeleteAttachmentButton } from '@/components/app-admin/DeleteAttachmentButton'
{% if cookiecutter.legal_documents != "excluded" -%}
import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
{% endif -%}
import { UploadAttachmentButton } from '@/components/app-admin/UploadAttachmentButton'
import { LibraryPicker } from '@/components/app/LibraryPicker'

import AttachmentPage from '@/app/admin/attachments/[id]/page'
import AttachmentsPage from '@/app/admin/attachments/page'
import LibraryPage from '@/app/admin/libraries/[key]/page'
import LibrariesPage from '@/app/admin/libraries/page'
{% if cookiecutter.legal_documents != "excluded" -%}
import { languages } from '@/i18n/config'
{% endif -%}
import { fileSize } from '@/lib/attachments'

import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { act{% if cookiecutter.legal_documents != "excluded" %}, cleanup{% endif %}, fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const LIBRARIES = [
  {
    key: 'legal',
    label: 'Legal documents',
    add_permission: 'attachments:manage:attachment',
    content_types: ['image/png'],
    max_size: 1024,
    sweep_after: 86400,
    files: 1,
    size: 512,
  },
  {
    key: 'open',
    label: 'Open',
    add_permission: null,
    content_types: null,
    max_size: null,
    sweep_after: null,
    files: 0,
    size: 0,
  },
]

const file = fc.record({
  id: fc.constantFrom('a1', 'a2'),
  name: fc.constantFrom('logo.png', 'terms.pdf'),
  alt: fc.constantFrom('', 'The logo'),
  content_type: fc.constantFrom('image/png', 'application/pdf'),
  size: fc.nat(10 * 1024 ** 2),
  libraries: fc.subarray(['legal', 'open', 'gone']),
  unused_since: fc.constantFrom(null, '2026-12-01T10:00:00Z'),
  created_at: fc.constant('2026-11-01T10:00:00Z'),
  // Undefined as a list answers it: isik gives uses in a detail alone.
  uses: fc.option(
    fc.subarray([
      { model: 'documents.DocumentText', id: 't1', field: 'body' },
      { model: 'shop.Product', id: '9', field: 'picture' },
    ]),
    { nil: undefined }
  ),
})
const event = fc.record({
  event_id: fc.nat(),
  action: fc.constantFrom('insert', 'update', 'delete', 'odd'),
  changes: fc.constantFrom(null, { name: ['a', 'b'] }),
  event_created_at: fc.constant('2026-12-02T10:00:00Z'),
})
const world = fc.record({
  files: fc.uniqueArray(file, { selector: (each) => each.id, maxLength: 2 }),
  history: fc.array(event, { maxLength: 3 }),
  manages: fc.boolean(),
  staff: fc.boolean(),
  answered: fc.boolean(),
  textFound: fc.boolean(),
})
type Drawn = typeof world extends fc.Arbitrary<infer T> ? T : never

// The API as the admin's pages read it; `answered` false is a backend that answers no list.
function backend(w: Drawn): typeof fetch {
  return (async (request: Request) => {
    const path = new URL(request.url).pathname
    const json = (body: unknown, headers: Record<string, string> = {}) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json', ...headers } })
    if (path === '/v0/users/me/')
      return json({
        id: 'me',
        is_staff: w.staff,
        is_superuser: false,
        permissions: w.manages ? ['attachments:manage:attachment'] : [],
      })
    if (path === '/v0/attachment-libraries/') return w.answered ? json(LIBRARIES) : new Response(null, { status: 500 })
    if (path === '/v0/attachments/')
      return w.answered ? json({ total_pages: 1, count: w.files.length, results: w.files }) : json({})
    const history = /^\/v0\/attachments\/([^/]+)\/history\/$/.exec(path)
    if (history) return w.answered ? json({ total_pages: 1, results: w.history }) : json({})
    const detail = /^\/v0\/attachments\/([^/]+)\/$/.exec(path)
    if (detail) {
      const found = w.files.find((each) => each.id === detail[1])
      return found ? json(found, { ETag: '"1"' }) : new Response(null, { status: 404 })
    }
    if (/^\/v0\/document-texts\//.test(path))
      return w.textFound ? json({ id: 't1', version: 'v7' }) : new Response(null, { status: 404 })
    return json({})
  }) as unknown as typeof fetch
}

async function open(page: () => unknown, served: typeof fetch) {
  freshDom()
  requestHeaders.value = new Headers({ host: 'admin.test-project.test', cookie: 'sessionid=abc' })
  requestCookies.value = { sessionid: 'abc' }
  vi.stubGlobal('fetch', served)
  try {
    render(<>{(await resolveServerTree((await page()) as React.ReactNode)) as React.ReactNode}</>)
    return 'shown'
  } catch (error) {
    if ((error as Error).message === 'NEXT_NOT_FOUND') return 'not found'
    throw error
  }
}

// An action isik may add later still shows, as itself.
const ODD = {
  files: [
    {
      id: 'a1',
      name: 'logo.png',
      alt: '',
      content_type: 'image/png',
      size: 1,
      libraries: [],
      unused_since: null,
      created_at: '2026-11-01T10:00:00Z',
      uses: undefined,
    },
  ],
  history: [{ event_id: 1, action: 'odd', changes: null, event_created_at: '2026-12-02T10:00:00Z' }],
  manages: true,
  staff: true,
  answered: true,
  textFound: true,
}

describe('the attachments pages', () => {
  test.prop([world], { examples: [[ODD], [{ ...ODD, answered: false }]] })(
    'show staff every file, one file, and the libraries; nobody else anything',
    async (w) => {
      const seen = w.staff || w.manages
      const listed = await open(
        () => AttachmentsPage({ searchParams: Promise.resolve({ unused: 'true' }) }),
        backend(w)
      )
      expect(listed).toBe(seen ? 'shown' : 'not found')
      if (seen) {
        for (const each of w.answered ? w.files : []) expect(screen.getAllByText(each.name).length).toBeGreaterThan(0)
        expect(screen.queryAllByRole('button', { name: 'Upload' }).length > 0).toBe(w.manages)
      }

      expect(await open(() => LibrariesPage(), backend(w))).toBe(seen ? 'shown' : 'not found')
      if (seen && w.answered) expect(screen.getByText('Kept')).toBeTruthy()

      for (const key of ['legal', 'gone']) {
        const library = () =>
          LibraryPage({ params: Promise.resolve({ key }), searchParams: Promise.resolve({ unused: 'true' }) })
        const found = seen && w.answered && key === 'legal'
        expect(await open(library, backend(w))).toBe(found ? 'shown' : 'not found')
        if (found) for (const each of w.files) expect(screen.getAllByText(each.name).length).toBeGreaterThan(0)
      }

      const asked = w.files[0]?.id ?? 'a9'
      const one = await open(() => AttachmentPage({ params: Promise.resolve({ id: asked }) }), backend(w))
      expect(one).toBe(seen && w.files[0] ? 'shown' : 'not found')
      if (one === 'shown') {
        const shown = w.files[0]
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(shown.name)
        expect(screen.getAllByText(fileSize(shown.size, 'en')).length).toBeGreaterThan(0)
        // Deleting is for whoever may change it, and only while nothing shows it.
        expect(screen.queryAllByRole('button', { name: 'Delete' }).length > 0).toBe(
          w.manages && shown.unused_since !== null
        )
      }
    }
  )
})

describe("an attachment's uses", () => {
  test.prop([fc.boolean(), fc.boolean()])(
    'link a document text to its version, and name it plainly when its text is gone',
    async (textFound, manages) => {
      const [shown] = fc.sample(file, 1)
      const w: Drawn = {
        files: [{ ...shown, uses: [{ model: 'documents.DocumentText', id: 't1', field: 'body' }] }],
        history: [],
        manages,
        staff: true,
        answered: true,
        textFound,
      }
      expect(await open(() => AttachmentPage({ params: Promise.resolve({ id: shown.id }) }), backend(w))).toBe('shown')
      const linked = document.querySelector('a[href="/documents/v7"]')
{%- if cookiecutter.legal_documents != "excluded" %}
      expect(linked !== null).toBe(textFound)
{%- else %}
      // There are no documents here to lead to.
      expect(linked).toBeNull()
{%- endif %}
      // Listed beside one nothing shows, each says whether it is in use.
      const unused = { ...shown, id: `${shown.id}-unused`, unused_since: '2026-12-01T10:00:00Z' }
      const listed = { ...w, files: [{ ...w.files[0], unused_since: null }, unused] }
      expect(await open(() => AttachmentsPage({ searchParams: Promise.resolve({}) }), backend(listed))).toBe('shown')
      expect(screen.getAllByText('In use').length).toBeGreaterThan(0)
      expect(screen.getAllByText(/^Unused since/).length).toBeGreaterThan(0)
      const library = () =>
        LibraryPage({ params: Promise.resolve({ key: 'legal' }), searchParams: Promise.resolve({}) })
      expect(await open(library, backend(listed))).toBe('shown')
      const rows = within(screen.getByRole('region', { name: 'Files' })).getAllByRole('row')
      expect(rows.slice(1).map((row) => row.lastElementChild!.textContent!.slice(0, 6))).toEqual(['In use', 'Unused'])
      // A backend with no files to answer leaves the page standing.
      const silent = (async (request: Request) =>
        new URL(request.url).pathname === '/v0/attachments/'
          ? new Response(null, { status: 500 })
          : backend(listed)(request)) as unknown as typeof fetch
      expect(await open(library, silent)).toBe('shown')
      expect(screen.getByText('No files yet.')).toBeTruthy()
    }
  )
})

const answering = (status: number) => {
  const sent = vi.fn(async () => new Response(status < 300 ? '{}' : '{"detail": "No."}', { status }))
  vi.stubGlobal('fetch', sent)
  return sent
}

describe('managing an attachment', () => {
  // An accepted save and move, with and without a library held, whatever the seed draws.
  test.prop([fc.constantFrom(200, 400, 412), fc.boolean(), fc.subarray(['legal', 'open']), fc.boolean()], {
    examples: [
      [200, true, ['legal'], true],
      [200, true, [], false],
      [412, true, ['legal'], true],
    ],
  })(
    'uploads, renames, moves between libraries and deletes, saying how each went',
    async (status, mayChange, holding, named) => {
      freshDom()
      const sent = answering(status)
      const { unmount } = render(<UploadAttachmentButton libraries={LIBRARIES as never} />)
      fireEvent.click(screen.getByRole('button', { name: 'Upload' }))
      fireEvent.change(screen.getByLabelText('File'), {
        target: { files: [new File(['png'], 'scan.png', { type: 'image/png' })] },
      })
      fireEvent.change(screen.getByLabelText('File'), { target: { files: [] } })
      fireEvent.change(screen.getByLabelText('File'), {
        target: { files: [new File(['png'], 'scan.png', { type: 'image/png' })] },
      })
      // Left empty, the name and alt are the file's own.
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: named ? 'Logo.png' : ' ' } })
      fireEvent.change(screen.getByLabelText('Alt text'), { target: { value: named ? 'Logo' : '' } })
      // Ticking one twice takes it out again.
      fireEvent.click(screen.getByRole('checkbox', { name: 'Open' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Legal documents' }))
      fireEvent.click(screen.getAllByRole('button', { name: 'Upload' }).at(-1)!)
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      await vi.waitFor(() => expect(status < 300 ? toast.success : toast.error).toHaveBeenCalled())
      // A refused upload keeps its dialog open, over everything else.
      unmount()
      render(
        <>
          <AttachmentDetailsForm id="a1" etag='"1"' name="logo.png" alt="" mayChange={mayChange} />
          <AttachmentLibraries id="a1" holding={holding} libraries={LIBRARIES as never} mayChange={mayChange} />
          <DeleteAttachmentButton id="a1" etag='"1"' />
        </>
      )
      if (mayChange) {
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'brand.png' } })
        fireEvent.change(screen.getAllByLabelText('Alt text').at(-1)!, { target: { value: 'Logo' } })
        const other = screen.queryByLabelText('Library to add it to')
        if (other) fireEvent.change(other, { target: { value: (other as HTMLSelectElement).value } })
        toast.success.mockClear()
        fireEvent.click(screen.getByRole('button', { name: 'Save' }))
        await vi.waitFor(() => expect(sent.mock.calls.length).toBeGreaterThan(1))
        // An accepted save says so and reads the page again.
        if (status < 300) await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved.'))
        if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
        toast.success.mockClear()
        const moves = [
          ...screen.queryAllByRole('button', { name: 'Remove' }),
          screen.queryByRole('button', { name: 'Add' }),
        ]
        for (const move of moves) if (move) fireEvent.click(move)
        if (status < 300 && moves.some(Boolean))
          await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Done.'))
      } else {
        expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
      }
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!)
      await vi.waitFor(() => expect(sent.mock.calls.length).toBeGreaterThan(1))
    }
  )
})

describe('picking from the library', () => {
  // Turned forward and back, and nothing found, whatever the draws.
  test.prop([fc.integer({ min: 0, max: 3 }), fc.nat(3), fc.string({ maxLength: 3 })], {
    examples: [
      [3, 2, ''],
      [2, 1, 'a'],
      [0, 0, 'a'],
    ],
  })(
    'pages through what is found, searches from the first page again, and hands back the pick',
    async (pages, turns, search) => {
      freshDom()
      const found = (page: number) =>
        pages === 0 ? [] : [{ id: `p${page}`, name: `p${page}.png`, alt: '', url: `https://api.test/p${page}` }]
      const find = vi.fn(async (_search: string, page: number) => ({ images: found(page), pages }))
      const onPick = vi.fn()
      render(<LibraryPicker find={find} onPick={onPick} />)
      fireEvent.click(screen.getByRole('button', { name: 'From library' }))
      await act(async () => {})
      for (let turn = 0; turn < turns; turn++) {
        const next = screen.queryByRole('button', { name: 'Next' })
        if (next && !next.hasAttribute('disabled')) fireEvent.click(next)
        await act(async () => {})
      }
      const previous = screen.queryByRole('button', { name: 'Previous' })
      if (previous && !previous.hasAttribute('disabled')) fireEvent.click(previous)
      fireEvent.change(screen.getByRole('textbox', { name: 'Search by name' }), { target: { value: search } })
      await act(async () => {})
      // A new search starts from the first page; the same empty one changes nothing.
      const [lastSearch, lastPage] = find.mock.lastCall!
      expect(lastSearch).toBe(search)
      if (search !== '') expect(lastPage).toBe(1)
      if (pages === 0) expect(screen.getByText('No image matches.')).toBeTruthy()
      else {
        fireEvent.click(screen.getByRole('button', { name: `p${lastPage}.png` }))
        expect(onPick).toHaveBeenCalledWith(found(lastPage)[0])
      }
    }
  )
})

{%- if cookiecutter.legal_documents != "excluded" %}
describe("a legal text's editor", () => {
  test.prop([fc.boolean()])(
    "puts in an image picked from its own libraries' files, found through the API",
    async (alt) => {
      freshDom()
      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({
                total_pages: 1,
                results: [
                  // The library a legal text draws on: its own, or the shared one when the bake chose no documents.
                  {
                    id: 'a1',
                    name: 'logo.png',
                    alt: alt ? 'Our logo' : '',
                    libraries: ['{{ "shared" if cookiecutter.legal_documents == "none" else "legal" }}'],
                  },
                  { id: 'a2', name: 'brand.png', alt: '', libraries: ['brand'] },
                ],
              }),
              { status: 200 }
            )
        )
      )
      const version = { id: 'v1', document: 'terms-of-service', label: '1', note: '', status: 'draft', texts: [] }
      render(
        <LegalVersionEditor version={version as never} etag='"v1"' texts={[]} languages={[...languages]} mayManage />
      )
      fireEvent.click(screen.getAllByRole('button', { name: 'From library' })[0])
      // Only what the text may show: brand's file stays out.
      fireEvent.click(await screen.findByRole('button', { name: 'logo.png' }))
      expect(screen.queryByRole('button', { name: 'brand.png' })).toBeNull()
      await vi.waitFor(() => expect(screen.getByRole('img', { name: alt ? 'Our logo' : 'logo.png' })).toBeTruthy())
    }
  )

  test.prop([fc.boolean()])(
    'finds nothing when the API answers with nothing, and uploads an image into the legal library',
    async (uploaded) => {
      freshDom()
      const fetcher = vi.fn(async (request: Request) =>
        request.method === 'POST'
          ? new Response(uploaded ? JSON.stringify({ id: 'n1', name: 'new.png' }) : '{}', {
              status: uploaded ? 201 : 400,
            })
          : new Response('{}', { status: 500 })
      )
      vi.stubGlobal('fetch', fetcher)
      const version = { id: 'v1', document: 'terms-of-service', label: '1', note: '', status: 'draft', texts: [] }
      render(
        <LegalVersionEditor version={version as never} etag='"v1"' texts={[]} languages={[...languages]} mayManage />
      )
      fireEvent.click(screen.getAllByRole('button', { name: 'From library' })[0])
      // A list that couldn't be read is an empty one, not a broken dialog.
      await vi.waitFor(() => expect(fetcher).toHaveBeenCalled())
      expect(screen.queryByRole('button', { name: 'logo.png' })).toBeNull()
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
      fireEvent.change(screen.getAllByLabelText('Add image')[0], {
        target: { files: [new File(['png'], 'new.png', { type: 'image/png' })] },
      })
      await vi.waitFor(() => expect(fetcher.mock.calls.some(([request]) => request.method === 'POST')).toBe(true))
      cleanup()
    }
  )
})
{%- endif %}
