import type React from 'react'

import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'

import { confirming, pressing } from '@/__tests__/support/confirming'
{% if cookiecutter.offline != "excluded" -%}
import { offlineCopy } from '@/__tests__/support/offline'
{% endif -%}
import { apiOrigin } from '@/lib/apiOrigin'
import { attachmentUrl } from '@/lib/attachmentUrls'

import type { ResolvedReference } from '@isikk/core/richtext/references'
import {% if cookiecutter.offline != "excluded" %}{ act, fireEvent, render, screen, waitFor }{% else %}{ fireEvent, render, screen, waitFor }{% endif %} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const refresh = vi.fn()
const push = vi.fn()
{%- if cookiecutter.offline != "excluded" %}
const offline = vi.hoisted(() => ({ copy: null as unknown }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline }))
{%- endif %}
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }))
function fakeEditor(label: string) {
  return { commands: { setContent: (doc: unknown) => (reloaded[label] = doc) } }
}
// What each stand-in editor was reloaded with after somebody else's change, by its label.
const reloaded: Record<string, unknown> = {}
// The editor itself is RichTextEditor's to test: here, a stand-in that changes the document and uploads on a click.
let uploaded: { id: string; url: string } | null | undefined
let picked: unknown
vi.mock('@/components/app/RichTextEditor', () => ({
  RichTextEditor: ({
    label,
    content,
    editable,
    onChange,
    uploadImage,
    pickImage,
    actions,
    onReady,
    variables,
    references,
  }: {
    label: string
    content: unknown
    editable: boolean
    onChange: (doc: unknown) => void
    uploadImage?: (file: File) => Promise<{ id: string; url: string } | null>
    pickImage?: (search: string, page: number) => Promise<unknown>
    actions?: React.ReactNode
    onReady?: (editor: unknown) => void
    variables?: { name: string }[]
    references: {
      find: { kinds: () => Promise<unknown> }
      resolved: ResolvedReference[]
      onNamed: (reference: ResolvedReference) => void
    }
  }) => (
    <div>
      <p>
        shown in {label}: {references.resolved.map((each) => each.text).join(', ')}
      </p>
      {editable && (
        <button onClick={() => references.onNamed({ ...PRIVACY, id: 'd2', text: 'Cookies' })}>refer {label}</button>
      )}
      {editable && <button onClick={() => references.find.kinds()}>find for {label}</button>}
      {variables && (
        <p>
          names in {label}: {variables.map((each) => each.name).join(', ')}
        </p>
      )}
      {onReady && <button onClick={() => onReady(fakeEditor(label))}>ready {label}</button>}
      <p data-testid={label}>{JSON.stringify(content)}</p>
      {editable && <button onClick={() => onChange({ type: 'doc', content: [] })}>change {label}</button>}
      {uploadImage && (
        <button onClick={async () => (uploaded = await uploadImage(new File(['x'], 'x.png', { type: 'image/png' })))}>
          upload {label}
        </button>
      )}
      {uploadImage && (
        <button onClick={async () => (uploaded = await uploadImage(new File(['yy'], 'y.png', { type: 'image/png' })))}>
          upload another {label}
        </button>
      )}
      {pickImage && <button onClick={async () => (picked = await pickImage('logo', 2))}>pick {label}</button>}
      {pickImage && <button onClick={async () => (picked = await pickImage('', 1))}>browse {label}</button>}
      {actions}
    </div>
  ),
}))

const PRIVACY = {
  kind: 'document',
  id: 'd1',
  show: 'latest',
  text: 'Privacy Policy',
  href: 'https://app.test/docs/legal/privacy-policy',
  hidden: false,
}

type Props = Parameters<typeof LegalVersionEditor>[0]
const VERSION = {
  id: 'v1',
  document: 'terms-of-service',
  label: '2',
  requires_reacceptance: true,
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
  references: [PRIVACY],
}
const TEXTS = [{ text: EN, etag: '"t1-1"' }] as unknown as Props['texts']

function editor(props: Partial<Props> = {}) {
  return render(
    <LegalVersionEditor version={VERSION} etag='"v1-1"' texts={TEXTS} languages={['en', 'tr']} mayManage {...props} />
  )
}

// What the server makes of '# Terms'.
const READ = {
  format: 'tiptap',
  doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Terms' }] }] },
}

function answering(body: object = {}, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  globalThis.fetch = fetchMock
  return fetchMock
}

// Each answer in turn, with the etag the server gives what it saved.
function answeringInTurn(...answers: { body?: object; status?: number; etag?: string }[]) {
  const fetchMock = vi.fn(async () => {
    const { body = {}, status = 200, etag } = answers.shift()!
    return new Response(JSON.stringify(body), { status, headers: etag ? { ETag: etag } : {} })
  })
  globalThis.fetch = fetchMock
  return fetchMock
}

async function sent(fetchMock: ReturnType<typeof vi.fn>, call = 0) {
  const request = fetchMock.mock.calls[call][0] as Request
  return {
    method: request.method,
    path: new URL(request.url).pathname,
    ifMatch: request.headers.get('If-Match'),
    body: request.body ? await request.clone().text() : null,
  }
}

// An error thrown in a click handler fails the test it was thrown in, rather than going uncaught.
const thrown: unknown[] = []
const keep = (event: ErrorEvent) => {
  thrown.push(event.error)
  event.preventDefault()
}
beforeEach(() => window.addEventListener('error', keep))
afterEach(() => {
  window.removeEventListener('error', keep)
  expect(thrown.splice(0)).toEqual([])
})

describe('LegalVersionEditor', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    uploaded = undefined
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('is drawn on the server, which has no location to read', () => {
    vi.stubGlobal('window', undefined)
    try {
      expect(
        renderToString(
          <LegalVersionEditor version={VERSION} etag='"v1-1"' texts={TEXTS} languages={['en']} mayManage />
        )
      ).toContain('shown in')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('asks the API what a text may refer to', async () => {
    const fetchMock = answering([] as object)
    editor({ languages: ['en'] })

    await userEvent.click(screen.getByText(/^find for/))

    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(request.url.startsWith(`${apiOrigin()}/v0/references/?`)).toBe(true)
  })

  it('opens each language on its saved text, or on an empty document where it has none', () => {
    editor()

    expect(screen.getByTestId('Text in English').textContent).toBe(JSON.stringify(EN.body.doc))
    expect(screen.getByTestId('Text in Türkçe').textContent).toBe(
      JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })
    )
  })

  it("saves a language's text against the version it was opened on", async () => {
    const fetchMock = answering()
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])

    expect(await sent(fetchMock)).toEqual({
      method: 'PATCH',
      path: '/v0/document-texts/t1/',
      ifMatch: '"t1-1"',
      body: JSON.stringify({ body: { format: 'tiptap', doc: { type: 'doc', content: [] } } }),
    })
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(refresh).toHaveBeenCalled()
  })

  it('keeps what was typed after a save of their own, and saves it again against the new version of the text', async () => {
    const fetchMock = answering()
    const view = editor()
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])

    // The refresh that save asked for lands with the text as saved, under a new etag, while they go on writing.
    const saved = {
      ...EN,
      body: { format: 'tiptap', doc: { type: 'doc', content: [{ type: 'paragraph' }, { type: 'paragraph' }] } },
    }
    const texts = [{ text: saved, etag: '"t1-2"' }] as unknown as Props['texts']
    view.rerender(
      <LegalVersionEditor version={VERSION} etag='"v1-1"' texts={texts} languages={['en', 'tr']} mayManage />
    )
    expect(screen.getByTestId('Text in English').textContent).toBe(JSON.stringify({ type: 'doc', content: [] }))

    fetchMock.mockClear()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
    expect(await sent(fetchMock)).toMatchObject({ method: 'PATCH', ifMatch: '"t1-2"' })
  })

  it("opens somebody else's change in place of what was open, once a save found the text changed", async () => {
    const fetchMock = answeringInTurn(
      { body: EN, etag: '"t1-2"' },
      { body: VERSION, etag: '"v1-mine"' },
      { body: { detail: 'Changed.' }, status: 412 },
      {},
      {}
    )
    const view = editor()
    await userEvent.click(screen.getByRole('button', { name: 'ready Text in English' }))
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
    expect(refresh).toHaveBeenCalled()

    const theirs = { type: 'doc', content: [{ type: 'heading' }] }
    const version = { ...VERSION, note: null } as unknown as Props['version']
    const texts = [
      { text: { ...EN, body: { format: 'tiptap', doc: theirs } }, etag: '"t1-3"' },
    ] as unknown as Props['texts']
    view.rerender(
      <LegalVersionEditor version={version} etag='"v1-2"' texts={texts} languages={['en', 'tr']} mayManage />
    )
    expect(screen.getByTestId('Text in English').textContent).toBe(JSON.stringify(theirs))
    expect(reloaded['Text in English']).toEqual(theirs)
    // Each language from its own text: Turkish has none, so it opens empty.
    expect(screen.getByTestId('Text in Türkçe').textContent).toBe(
      JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })
    )
    // Their version cleared the note, so it shows empty rather than what was open.
    expect(screen.getByLabelText('What changed')).toHaveProperty('value', '')

    // From here on, saves go on from theirs, not from what this page saved before.
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    expect((await sent(fetchMock, 3)).ifMatch).toBe('"t1-3"')
    expect((await sent(fetchMock, 4)).ifMatch).toBe('"v1-2"')

    // The refresh those saves asked for is this page's own: it replaces nothing that is open.
    const later = [
      { text: { ...EN, body: { format: 'tiptap', doc: { type: 'doc', content: [] } } }, etag: '"t1-4"' },
    ] as unknown as Props['texts']
    view.rerender(
      <LegalVersionEditor version={version} etag='"v1-3"' texts={later} languages={['en', 'tr']} mayManage />
    )
    expect(screen.getByTestId('Text in English').textContent).toBe(JSON.stringify(theirs))
  })

{%- if cookiecutter.offline != "excluded" %}
  describe('with nothing answering', () => {
    let device: Awaited<ReturnType<typeof offlineCopy>>
    beforeEach(async () => {
      device = await offlineCopy()
      offline.copy = device.copy
      globalThis.fetch = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))
    })
    afterEach(() => {
      device.copy.close()
      offline.copy = null
    })
    const save = (at: number) => userEvent.click(screen.getAllByRole('button', { name: 'Save' })[at])
    const publish = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Publish' })
    const WAITS = "A change to this draft hasn't been sent yet. Publish it once it has."

    it('leaves a text on the device, and holds publishing back until it was sent', async () => {
      editor({ title: 'Terms of service' })
      expect(publish().disabled).toBe(false)
      await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
      await save(0)

      expect(toast.info).toHaveBeenCalledExactlyOnceWith("Waiting: takes effect when you're online")
      expect(await device.copy.pendingEntries()).toMatchObject([
        {
          model: 'document-texts',
          id: 't1',
          body: { body: { format: 'tiptap', doc: { type: 'doc', content: [] } } },
          etag: '"t1-1"',
          label: 'Terms of service 2, English',
        },
      ])
      await screen.findByText(WAITS)
      expect(publish().disabled).toBe(true)

      device.on.line = true
      await act(() => device.copy.sync())
      await waitFor(() => expect(publish().disabled).toBe(false))
      expect(screen.queryByText(WAITS)).toBeNull()
      expect(refresh).toHaveBeenCalledOnce()
    })

    it("leaves only what changed of the version's own details, and saves on from what was sent", async () => {
      const view = editor()
      fireEvent.change(screen.getByLabelText('What changed'), { target: { value: 'Shorter' } })
      await save(1)
      fireEvent.click(screen.getByLabelText('People must agree to it again'))
      fireEvent.change(screen.getByLabelText(/^In force from/), { target: { value: '2026-05-01T09:30' } })
      await save(1)

      const [entry] = await device.copy.pendingEntries()
      expect(entry).toMatchObject({ model: 'document-versions', id: 'v1', label: 'terms-of-service 2' })
      expect(entry.body).toEqual({
        note: 'Shorter',
        requires_reacceptance: false,
        effective_at: expect.stringMatching(/^2026-0[45]-\d\dT\d\d:\d\d:00Z$/),
      })

      device.on.line = true
      await act(() => device.copy.sync())
      await waitFor(() => expect(refresh).toHaveBeenCalled())
      view.rerender(<LegalVersionEditor version={VERSION} etag='"v1-9"' texts={TEXTS} languages={['en']} mayManage />)
      const fetchMock = answering()
      await save(1)
      expect((await sent(fetchMock)).ifMatch).toBe('"v1-9"')
    })

    it.each([
      ['What changed', { note: 'Shorter' }],
      ['People must agree to it again', { requires_reacceptance: false }],
    ])('leaves only the one detail that changed: %s', async (label, body) => {
      editor({ version: { ...VERSION, note: null, effective_at: '2026-05-01T09:30:00Z' } as never })
      const field = screen.getByLabelText(label)
      if ('note' in body) fireEvent.change(field, { target: { value: body.note } })
      else fireEvent.click(field)
      await save(1)
      expect((await device.copy.pendingEntries())[0].body).toEqual(body)
    })

    it('leaves nothing of what only the server can do: read Markdown, or start a text', async () => {
      editor()
      await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
      await userEvent.type(screen.getByRole('textbox', { name: /Markdown/ }), '# Terms')
      await userEvent.click(screen.getByRole('button', { name: 'Read Markdown' }))
      expect(toast.error).toHaveBeenCalledOnce()
      await userEvent.keyboard('{Escape}')
      await userEvent.click(screen.getByRole('tab', { name: 'Türkçe' }))
      await save(0)
      expect(toast.error).toHaveBeenCalledTimes(2)
      expect(await device.copy.pendingEntries()).toEqual([])
    })
  })

{%- endif %}

  it('starts the text of a language the version has none in', async () => {
    const fetchMock = answering({}, 201)
    editor()

    await userEvent.click(screen.getByRole('tab', { name: 'Türkçe' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])

    const request = await sent(fetchMock)
    expect([request.method, request.path]).toEqual(['POST', '/v0/document-texts/'])
    expect(JSON.parse(request.body!)).toEqual({
      version: 'v1',
      language: 'tr',
      body: { format: 'tiptap', doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('saves a new text again against what it made, before the page has caught up with either save', async () => {
    const fetchMock = answeringInTurn(
      { body: { ...EN, id: 't2', language: 'tr' }, status: 201, etag: '"t2-1"' },
      { body: { ...EN, id: 't2', language: 'tr' }, etag: '"t2-2"' },
      {}
    )
    editor()
    await userEvent.click(screen.getByRole('tab', { name: 'Türkçe' }))

    for (let save = 0; save < 3; save++) await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])

    expect(await sent(fetchMock, 0)).toMatchObject({ method: 'POST', path: '/v0/document-texts/' })
    expect(await sent(fetchMock, 1)).toMatchObject({
      method: 'PATCH',
      path: '/v0/document-texts/t2/',
      ifMatch: '"t2-1"',
    })
    expect(await sent(fetchMock, 2)).toMatchObject({
      method: 'PATCH',
      path: '/v0/document-texts/t2/',
      ifMatch: '"t2-2"',
    })
  })

  it("saves the version again against its own last save's etag, and publishes against it too", async () => {
    const fetchMock = answeringInTurn({ body: VERSION, etag: '"v1-2"' }, { body: VERSION, etag: '"v1-3"' }, {})
    editor()

    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    expect((await sent(fetchMock, 1)).ifMatch).toBe('"v1-2"')
    expect((await sent(fetchMock, 2)).ifMatch).toBe('"v1-3"')
  })

  it('reads pasted Markdown into a text, once there is some, and shows what the server read', async () => {
    const fetchMock = answering({ id: 't9', body: READ })
    editor()
    await userEvent.click(screen.getByRole('button', { name: 'ready Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
    const read = await screen.findByRole('button', { name: 'Read Markdown' })
    expect(read.hasAttribute('disabled')).toBe(true)

    const box = screen.getByLabelText('Or read Markdown into the English text') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: '# Terms' } })
    expect(box.value).toBe('# Terms')
    await userEvent.click(read)

    expect(JSON.parse((await sent(fetchMock)).body!)).toEqual({ markdown: '# Terms' })
    // Read and saved: the form folds away on the text it filled.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Import Markdown' })).toBeNull())
    expect(reloaded['Text in English']).toEqual(READ.doc)
    expect(screen.getByTestId('Text in English').textContent).toBe(JSON.stringify(READ.doc))
  })

  it('shows what was read even before the editor said it was ready', async () => {
    answering({ id: 't9', body: READ })
    editor()
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
    fireEvent.change(screen.getByLabelText('Or read Markdown into the English text'), { target: { value: '# Terms' } })
    await userEvent.click(screen.getByRole('button', { name: 'Read Markdown' }))

    await waitFor(() => expect(screen.getByTestId('Text in English').textContent).toBe(JSON.stringify(READ.doc)))
    expect(screen.queryByRole('region', { name: 'Import Markdown' })).toBeNull()
  })

  it('keeps the Markdown open when it could not be saved, to try again', async () => {
    answering({ detail: 'No.' }, 400)
    editor()
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
    fireEvent.change(screen.getByLabelText('Or read Markdown into the English text'), { target: { value: '# Terms' } })
    await userEvent.click(screen.getByRole('button', { name: 'Read Markdown' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByRole('region', { name: 'Import Markdown' })).toBeTruthy()
    // Until they close it themselves.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('region', { name: 'Import Markdown' })).toBeNull()
  })

  it('saves what changed, when it comes into force, as an instant, and whether people agree again', async () => {
    const fetchMock = answering()
    editor()

    fireEvent.change(screen.getByLabelText('What changed'), { target: { value: 'Shorter' } })
    fireEvent.change(screen.getByLabelText(/In force from/), { target: { value: '2026-05-01T09:30' } })
    const reaccept = screen.getByLabelText('People must agree to it again') as HTMLInputElement
    expect(reaccept.checked).toBe(true)
    await userEvent.click(reaccept)
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])

    const request = await sent(fetchMock)
    expect([request.method, request.path, request.ifMatch]).toEqual(['PATCH', '/v0/document-versions/v1/', '"v1-1"'])
    expect(JSON.parse(request.body!)).toEqual({
      note: 'Shorter',
      effective_at: new Date('2026-05-01T09:30').toISOString().replace('.000Z', 'Z'),
      requires_reacceptance: false,
    })
  })

  it('shows a date already set in the local zone, and saves a cleared one as none', async () => {
    const fetchMock = answering()
    editor({
      version: { ...VERSION, effective_at: '2026-05-01T09:30:00Z', note: null } as unknown as Props['version'],
    })
    const date = screen.getByLabelText(/In force from/) as HTMLInputElement
    const local = new Date('2026-05-01T09:30:00Z')
    expect(new Date(date.value).getTime()).toBe(local.getTime() - (local.getTime() % 60000))
    expect((screen.getByLabelText('What changed') as HTMLInputElement).value).toBe('')

    fireEvent.change(date, { target: { value: '' } })
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])

    expect(JSON.parse((await sent(fetchMock)).body!)).toEqual({
      note: '',
      effective_at: null,
      requires_reacceptance: true,
    })
  })

  it('publishes the draft', async () => {
    const fetchMock = answering()
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    const request = await sent(fetchMock)
    expect([request.method, request.path, request.ifMatch]).toEqual([
      'POST',
      '/v0/document-versions/v1/publish/',
      '"v1-1"',
    ])
    expect(toast.success).toHaveBeenCalledWith('Published.')
    expect(refresh).toHaveBeenCalled()
  })

  // Each thing to change, with the Save that keeps it: a text's comes first, the version's own after both texts'.
  const CHANGES: [string, () => Promise<void>, number][] = [
    ['a text', () => userEvent.click(screen.getByRole('button', { name: 'change Text in English' })), 0],
    ['the note', () => userEvent.type(screen.getByLabelText('What changed'), '!'), 1],
    [
      'the date',
      async () =>
        void fireEvent.change(screen.getByLabelText(/In force from/), { target: { value: '2027-01-01T10:00' } }),
      1,
    ],
    ['whether people agree again', () => userEvent.click(screen.getByLabelText('People must agree to it again')), 1],
  ]
  const publish = () => screen.getByRole('button', { name: 'Publish' })
  const WAITS = "Save your changes first. A published version can't be changed."

  it.each(CHANGES)('publishes nothing while %s is changed and not saved, and says why', async (_what, change, save) => {
    answering()
    editor()
    expect(
      [publish()].map((button) => [button.hasAttribute('disabled'), button.getAttribute('aria-describedby')])
    ).toEqual([[false, null]])

    await change()
    expect(publish()).toHaveProperty('disabled', true)
    expect(document.getElementById(publish().getAttribute('aria-describedby')!)?.textContent).toBe(WAITS)

    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[save])
    expect(publish()).toHaveProperty('disabled', false)
    expect(screen.queryByText(WAITS)).toBeNull()
  })

  it.each(CHANGES)('still publishes nothing once saving %s failed', async (_what, change, save) => {
    answering({ detail: 'No.' }, 400)
    editor()
    await change()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[save])

    expect(toast.error).toHaveBeenCalled()
    expect(publish()).toHaveProperty('disabled', true)
  })

  it.each(CHANGES)('publishes once %s is saved at the second try', async (_what, change, save) => {
    answeringInTurn({ body: { detail: 'No.' }, status: 400 }, {})
    editor()
    await change()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[save])
    expect(publish()).toHaveProperty('disabled', true)

    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[save])

    await waitFor(() => expect(publish()).toHaveProperty('disabled', false))
  })

  it('still publishes nothing once Markdown failed to replace what was changed', async () => {
    answering({ detail: 'No.' }, 400)
    editor()
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
    await userEvent.type(screen.getByLabelText('Or read Markdown into the English text'), '# Terms')
    await userEvent.click(screen.getByRole('button', { name: 'Read Markdown' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(publish()).toHaveProperty('disabled', true))
  })

  it("says the version's own details were saved, or could not be", async () => {
    answering()
    editor()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved.'))
    answering({ detail: undefined }, 500)
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
  })

  it('waits for what was typed while a save was under way too', async () => {
    let answer!: (response: Response) => void
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)))
    editor()
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    answer(new Response('{}'))

    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(publish()).toHaveProperty('disabled', true)
  })

  it('publishes once Markdown read into the text took the place of what was changed', async () => {
    answering({ ...EN, body: READ })
    editor()
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
    await userEvent.type(screen.getByLabelText('Or read Markdown into the English text'), '# Terms')
    await userEvent.click(screen.getByRole('button', { name: 'Read Markdown' }))

    await waitFor(() => expect(publish()).toHaveProperty('disabled', false))
  })

  it("publishes once somebody else's version took the place of what was changed", async () => {
    answering({ detail: 'Changed.' }, 412)
    const view = editor()
    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
    expect(publish()).toHaveProperty('disabled', true)

    view.rerender(
      <LegalVersionEditor version={VERSION} etag='"v1-2"' texts={TEXTS} languages={['en', 'tr']} mayManage />
    )
    expect(publish()).toHaveProperty('disabled', false)
  })

  it('tabs each language by its own name, opens on the first, and opens the Markdown box and the date empty', async () => {
    editor()

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['English', 'Türkçe'])
    expect(screen.getByRole('tab', { name: 'English' }).getAttribute('aria-selected')).toBe('true')
    // Both kept mounted, so a tab switched away from keeps what was typed in it.
    expect(screen.getByTestId('Text in Türkçe')).toBeTruthy()
    const version = screen.getByRole('complementary', { name: 'This version' })
    expect(version.querySelector('h2')?.textContent).toBe('This version')
    expect((screen.getByLabelText(/In force from/) as HTMLInputElement).value).toBe('')
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])
    expect(
      ((await screen.findByLabelText('Or read Markdown into the English text')) as HTMLTextAreaElement).value
    ).toBe('')
    expect(screen.getByRole('region', { name: 'Import Markdown' })).toBeTruthy()
  })

  it('shows a date in the zone of whoever reads it', () => {
    editor({ version: { ...VERSION, effective_at: '2026-05-01T09:30:00Z' } as unknown as Props['version'] })

    const local = new Date('2026-05-01T09:30:00Z')
    const two = (n: number) => String(n).padStart(2, '0')
    expect((screen.getByLabelText(/In force from/) as HTMLInputElement).value).toBe(
      `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}T${two(local.getHours())}:${two(local.getMinutes())}`
    )
  })

  it('reads no Markdown that is only blank', async () => {
    editor()
    await userEvent.click(screen.getAllByRole('button', { name: 'Import Markdown' })[0])

    fireEvent.change(await screen.findByLabelText('Or read Markdown into the English text'), {
      target: { value: '   ' },
    })

    expect(screen.getByRole('button', { name: 'Read Markdown' }).hasAttribute('disabled')).toBe(true)
  })

  it.each([
    ['Save', 0, "It couldn't be saved."],
    ['Publish', 0, "It couldn't be published."],
    ['Delete draft', 0, "The draft couldn't be deleted."],
  ])('says so in its own words when %s fails with nothing said', async (name, index, message) => {
    answering({}, 500)
    editor()

    await pressing(screen.getAllByRole('button', { name })[index])

    expect(toast.error).toHaveBeenCalledWith(message)
  })

  it.each([
    ['Save', 0],
    ['Publish', 0],
    ['Delete draft', 0],
  ])('reads the page again when %s finds it changed since', async (name, index) => {
    answering({ detail: 'stale', current: {} }, 412)
    editor()

    await pressing(screen.getAllByRole('button', { name })[index])

    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('says a deleted draft is gone', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 204 }))
    editor()

    await confirming(
      screen.getByRole('button', { name: 'Delete draft' }),
      "Delete this draft?What was written is gone. This can't be undone."
    )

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

    await confirming(screen.getByRole('button', { name: 'Delete draft' }))

    const request = await sent(fetchMock)
    expect([request.method, request.path, request.ifMatch]).toEqual(['DELETE', '/v0/document-versions/v1/', '"v1-1"'])
    expect(push).toHaveBeenCalledWith('/documents')
  })

  it('uploads an image and hands the editor its id and where it is served', async () => {
    answering({ id: 'a1' }, 201)
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'upload Text in English' }))

    expect(uploaded).toEqual({ id: 'a1', url: attachmentUrl(apiOrigin(), 'a1') })
  })

  it('uploads into the legal library for the text field, under a key, a fresh one once the upload went through', async () => {
    const fetchMock = answering({ id: 'a1' }, 201)
    // What the form holds is the client's to test, in a real FormData: jsdom's can't be read back off a Request.
    const append = vi.spyOn(FormData.prototype, 'append')
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'upload Text in English' }))
    await userEvent.click(screen.getByRole('button', { name: 'upload Text in English' }))

    const [first, second] = (fetchMock.mock.calls as unknown as [Request][]).map(([request]) => request)
    expect([first.method, new URL(first.url).pathname]).toEqual(['POST', '/v0/attachments/'])
    expect(
      append.mock.calls.slice(0, 3).map(([name, value]) => [name, typeof value === 'string' ? value : 'file'])
    ).toEqual([
      ['file', 'file'],
      ['libraries', 'legal'],
      ['field', 'documents.DocumentText.body'],
    ])
    expect(first.headers.get('Idempotency-Key')).toBeTruthy()
    expect(second.headers.get('Idempotency-Key')).not.toBe(first.headers.get('Idempotency-Key'))
    append.mockRestore()
  })

  it('uploads another file under a key of its own after a refused one', async () => {
    const fetchMock = answering({}, 400)
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'upload Text in English' }))
    await userEvent.click(screen.getByRole('button', { name: 'upload another Text in English' }))

    const [first, second] = (fetchMock.mock.calls as unknown as [Request][]).map(([request]) => request)
    expect(second.headers.get('Idempotency-Key')).not.toBe(first.headers.get('Idempotency-Key'))
  })

  it('hands the editor nothing when the upload is refused', async () => {
    answering({}, 400)
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'upload Text in English' }))

    expect(uploaded).toBeNull()
  })

  it('shows a published version, or one the reader may not change, with nothing to do to it', () => {
    editor({ mayManage: false })

    // Not even Write or Preview: with nothing to write, the text already shows as it reads.
    expect(screen.queryAllByRole('button')).toEqual([])
    expect(screen.queryByLabelText(/Or read Markdown/)).toBeNull()
    expect(screen.getByLabelText('What changed').hasAttribute('disabled')).toBe(true)
    expect(screen.getByLabelText(/In force from/).hasAttribute('disabled')).toBe(true)
    expect(screen.getByLabelText('People must agree to it again').hasAttribute('disabled')).toBe(true)
  })

  it('previews the text as it stands, unsaved changes and all, keeping the editor and its history behind it', async () => {
    editor()
    const write = screen.getByRole('button', { name: 'Write' })
    const preview = screen.getByRole('button', { name: 'Preview' })
    expect(screen.getByRole('group', { name: 'Write or preview' })).toBeTruthy()
    expect([write.getAttribute('aria-pressed'), preview.getAttribute('aria-pressed')]).toEqual(['true', 'false'])
    expect([write.className, preview.className]).toEqual([
      expect.stringContaining('bg-secondary'),
      expect.stringContaining('hover:bg-muted'),
    ])
    expect(screen.queryByTestId('Preview of the text in English')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'change Text in English' }))
    await userEvent.click(preview)

    expect([write.getAttribute('aria-pressed'), preview.getAttribute('aria-pressed')]).toEqual(['false', 'true'])
    expect(screen.getByTestId('Preview of the text in English').textContent).toBe('{"type":"doc","content":[]}')
    expect(screen.queryByRole('button', { name: 'change Preview of the text in English' })).toBeNull()
    expect(preview.className).toContain('bg-secondary')
    // The editor stays mounted, hidden.
    expect(screen.getByTestId('Text in English').closest('[hidden]')).not.toBeNull()

    await userEvent.click(write)
    expect(screen.queryByTestId('Preview of the text in English')).toBeNull()
    expect(screen.getByTestId('Text in English').closest('[hidden]')).toBeNull()
  })

  it("finds images in the legal texts' own libraries alone, searched and paged, served from the API", async () => {
    const fetchMock = answering({
      total_pages: 3,
      results: [
        { id: 'a1', name: 'logo.png', alt: 'Logo', libraries: ['shared'] },
        { id: 'a2', name: 'brand.png', alt: '', libraries: ['brand'] },
        { id: 'a3', name: 'seal.png', alt: '', libraries: ['brand', 'legal'] },
      ],
    })
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'pick Text in English' }))

    const url = new URL((fetchMock.mock.calls[0] as unknown as [Request])[0].url)
    expect([url.pathname, url.searchParams.get('content_type'), url.searchParams.get('search')]).toEqual([
      '/v0/attachments/',
      'image/*',
      'logo',
    ])
    expect(url.searchParams.get('page')).toBe('2')
    expect(picked).toEqual({
      images: [
        { id: 'a1', name: 'logo.png', alt: 'Logo', libraries: ['shared'], url: attachmentUrl(apiOrigin(), 'a1') },
        { id: 'a3', name: 'seal.png', alt: '', libraries: ['brand', 'legal'], url: attachmentUrl(apiOrigin(), 'a3') },
      ],
      pages: 3,
    })
  })

  it('asks for no search at all when nothing is typed', async () => {
    const fetchMock = answering({ total_pages: 1, results: [] })
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'browse Text in English' }))

    expect(new URL((fetchMock.mock.calls[0] as unknown as [Request])[0].url).searchParams.has('search')).toBe(false)
  })

  it('finds nothing, rather than failing, when the API answers with nothing', async () => {
    answering({}, 500)
    editor()

    await userEvent.click(screen.getByRole('button', { name: 'pick Text in English' }))

    expect(picked).toEqual({ images: [], pages: 0 })
  })

  it('offers no picking from the library to somebody who may not change the text', () => {
    editor({ mayManage: false })

    expect(screen.queryByRole('button', { name: 'pick Text in English' })).toBeNull()
  })

  it('shows what the texts name as saved, and one put in since, in every language and the preview', async () => {
    const user = userEvent.setup()
    editor()
    expect(screen.getByText('shown in Text in English: Privacy Policy')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'refer Text in English' }))

    expect(screen.getByText('shown in Text in English: Privacy Policy, Cookies')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Preview' }))
    expect(screen.getByText('shown in Preview of the text in English: Privacy Policy, Cookies')).toBeTruthy()
  })

  it('gives the text being written what it may name, and nothing to name to whoever may not write', () => {
    const variables = [
      { name: 'company', label: 'Company name', snapshot: true, value: 'Acme', source: null, frozen_at: null },
    ]
    const texts = [{ text: { ...EN, variables }, etag: '"t1-1"' }] as unknown as Props['texts']
    const { unmount } = editor({ texts })
    expect(screen.getByText('names in Text in English: company')).toBeTruthy()
    unmount()

    editor({ mayManage: false, texts })
    expect(screen.queryByText(/^names in Text in English/)).toBeNull()
  })
})
