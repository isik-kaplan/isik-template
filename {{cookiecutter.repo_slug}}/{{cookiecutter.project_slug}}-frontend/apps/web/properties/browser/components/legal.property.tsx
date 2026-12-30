{% if cookiecutter.legal_documents != "excluded" -%}
import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
import { NewDraftButton } from '@/components/app-admin/NewDraftButton'
{% endif -%}
import { RichTextEditor } from '@/components/app/RichTextEditor'
{%- if cookiecutter.legal_documents != "excluded" %}

import { languages } from '@/i18n/config'
import { languageName } from '@/lib/languageName'
{%- endif %}

import { confirming, freshDom } from '../../support/dom'
{%- if cookiecutter.legal_documents != "excluded" %}
import { NOT_FOUND, calls, navigation, toast } from '../../support/requests'
{%- endif %}
import { test } from '@fast-check/vitest'
import { {% if cookiecutter.legal_documents != "excluded" %}act, {% endif %}fireEvent, render, screen{% if cookiecutter.legal_documents != "excluded" %}, within{% endif %} } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
{% if cookiecutter.legal_documents != "excluded" -%}
import type { Editor } from '@tiptap/core'
{% endif -%}
import fc from 'fast-check'
{%- if cookiecutter.legal_documents != "excluded" %}
import { renderToString } from 'react-dom/server'
{%- endif %}
import { describe, expect, vi } from 'vitest'

{% if cookiecutter.legal_documents != "excluded" -%}
const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

// The editor asks what a text may name as it opens, which is no act of the person's: answered apart, with nothing.
const besideReferences = (sent: (request: Request) => Promise<Response>) => async (request: Request) =>
  new URL(request.url).pathname.startsWith('/v0/references/')
    ? new Response('[]', { headers: { 'Content-Type': 'application/json' } })
    : sent(request)

const answering = (status: number, body: unknown = {}) => {
  const sent = vi.fn(async () => json(status, body))
  vi.stubGlobal('fetch', besideReferences(sent))
  return sent
}

{% endif -%}
const word = fc.stringMatching(/^[a-z]{1,8}$/)
const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
{%- if cookiecutter.legal_documents != "excluded" %}

describe('a new draft', () => {
  test.prop(
    [
      fc.option(fc.constantFrom('1', '1.4.0'), { nil: null }),
      fc.option(fc.constantFrom('2', '3'), { nil: null }),
      fc.boolean(),
      fc.constantFrom(201, 400),
    ],
    // One whose label is typed in: about one run in a hundred draws none.
    { examples: [['1.4.0', null, false, 201]] }
  )(
    'is started from the version given, else empty, labelled as its document says, and opened once it exists',
    async (fromVersion, nextLabel, reaccept, status) => {
      freshDom()
      const sent = answering(status, { id: 'v9' })
      render(<NewDraftButton document="terms-of-service" fromVersion={fromVersion} nextLabel={nextLabel} />)

      fireEvent.click(screen.getByRole('button', { name: 'New draft' }))
      const start = await screen.findByRole('button', { name: 'Start draft' })
      if (nextLabel === null) {
        // Nothing to start until the label is typed in.
        expect(start.hasAttribute('disabled')).toBe(true)
        fireEvent.change(screen.getByLabelText('Version'), { target: { value: ' 2.0.0 ' } })
      } else expect(screen.getByText(`It will be version ${nextLabel}.`)).toBeTruthy()
      if (!reaccept) fireEvent.click(screen.getByLabelText('People must agree to it again'))
      fireEvent.click(start)
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      expect(await request.json()).toEqual({
        document: 'terms-of-service',
        requires_reacceptance: reaccept,
        ...(fromVersion === null ? {} : { from_version: fromVersion }),
        ...(nextLabel === null ? { label: '2.0.0' } : {}),
      })
      if (status === 201) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/documents/v9'))
      else await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
    }
  )
})

const written = fc.subarray([...languages])

// React's own, by another name: the properties below call what they do an act.
const reacting = act
const ACTS = ['save text', 'read markdown', 'save version', 'publish', 'delete', 'upload'] as const

describe("a legal document's version", () => {
  // One property per act, so each is reached every run, and one for a reader who may change nothing.
  for (const act of [...ACTS, 'nothing'] as const)
    test.prop([
      written,
      word,
      fc.constantFrom(200, 412),
      fc.option(word, { nil: null }),
      fc.constantFrom('', '2026-05-01T09:30'),
      fc.boolean(),
    ])(
      `is changed only by whoever may, each act sent where it belongs: ${act}`,
      async (languagesWritten, typed, status, note, date, reaccept) => {
        const mayManage = act !== 'nothing'
        freshDom()
        const texts = languagesWritten.map((language, index) => ({
          text: {
            id: `t${index}`,
            version: 'v1',
            language,
            body: { format: 'tiptap', doc: doc(typed) },
            references: [],
          },
          etag: `"t${index}"`,
        }))
        const version = {
          id: 'v1',
          document: 'terms-of-service',
          label: '1',
          requires_reacceptance: true,
          note,
          status: 'draft',
          effective_at: null,
          texts: [],
        }
        // What a success is for each act; an upload refused is a 400, which hands the editor nothing to put in.
        const succeeded = { delete: 204, upload: 201 }[act as string] ?? 200
        const failed = act === 'upload' ? 400 : 412
        const sent = answering(status === 200 ? succeeded : failed, {
          id: 'a1',
          detail: 'stale',
          current: {},
        })
        const { rerender } = render(
          <LegalVersionEditor
            version={version as never}
            etag='"v1"'
            texts={texts as never}
            languages={[...languages]}
            mayManage={mayManage}
          />
        )

        if (!mayManage) {
          expect(screen.queryAllByRole('button')).toEqual([])
          return
        }
        const first = languages[0]
        expect((screen.getByLabelText('What changed') as HTMLInputElement).value).toBe(note ?? '')
        const change = () => {
          fireEvent.change(screen.getByLabelText('What changed'), { target: { value: typed } })
          fireEvent.change(screen.getByLabelText(/In force from/), { target: { value: date } })
          if (!reaccept) fireEvent.click(screen.getByLabelText('People must agree to it again'))
        }
        // What isn't saved holds publishing back.
        if (act !== 'publish') change()
        if (act === 'upload') {
          await vi.waitFor(() => expect(screen.getAllByLabelText('Add image')).toHaveLength(languages.length))
          fireEvent.change(screen.getAllByLabelText('Add image')[0], {
            target: { files: [new File(['x'], 'x.png', { type: 'image/png' })] },
          })
          await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(1))
          if (status !== 200) {
            expect(screen.queryAllByRole('img')).toEqual([])
            return
          }
          await vi.waitFor(() => expect(screen.getAllByRole('img').length).toBeGreaterThan(0))
          // The editor draws the image before React has the new text to save.
          await reacting(async () => undefined)
          // The open language's Save comes first; the version's is beside the page.
          fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
          await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(2))
          const saved = calls(sent)[1][0] as Request
          expect(JSON.stringify(await saved.json())).toContain('"attachment":"a1"')
          return
        }
        if (act === 'save text') fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
        if (act === 'read markdown') {
          const opener = screen.getAllByRole('button', { name: 'Import Markdown' })[0]
          fireEvent.click(opener)
          fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
          expect([screen.queryByRole('button', { name: 'Read Markdown' }), document.activeElement]).toEqual([
            null,
            opener,
          ])
          fireEvent.click(opener)
          fireEvent.change(await screen.findByLabelText(`Or read Markdown into the ${languageName(first)} text`), {
            target: { value: typed },
          })
          fireEvent.click(screen.getByRole('button', { name: 'Read Markdown' }))
        }
        if (act === 'save version') fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
        if (act === 'publish') {
          if (texts.length === 0) {
            expect(screen.getByRole('button', { name: 'Publish' }).hasAttribute('disabled')).toBe(true)
            return
          }
          fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
          change()
          const isChanged = typed !== (note ?? '') || date !== '' || !reaccept
          expect(screen.queryByText(/^Save your changes first/) !== null).toBe(isChanged)
        }
        if (act === 'delete') await confirming(screen.getByRole('button', { name: 'Delete draft' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        const path = new URL(request.url).pathname
        const existing = texts.find(({ text }) => text.language === first)
        const where = {
          'save text': existing ? `/v0/document-texts/${existing.text.id}/` : '/v0/document-texts/',
          'read markdown': existing ? `/v0/document-texts/${existing.text.id}/` : '/v0/document-texts/',
          'save version': '/v0/document-versions/v1/',
          publish: '/v0/document-versions/v1/publish/',
          delete: '/v0/document-versions/v1/',
        }[act]
        expect(path).toBe(where)
        expect(request.headers.get('Idempotency-Key')).toBeTruthy()
        if (act === 'save version') {
          const saved = await request.clone().json()
          expect([saved.effective_at, saved.requires_reacceptance]).toEqual([
            date ? new Date(date).toISOString().replace('.000Z', 'Z') : null,
            reaccept,
          ])
        }
        if (status !== 412) return
        await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
        // The page read again: the editor takes up what the server has now, over what was typed.
        // One act brings back a version with no note at all, which reads as an empty field.
        const theirs = { ...version, note: act === 'save version' ? null : 'theirs' }
        rerender(
          <LegalVersionEditor
            version={theirs as never}
            etag='"v2"'
            texts={texts as never}
            languages={[...languages]}
            mayManage={mayManage}
          />
        )
        await vi.waitFor(() =>
          expect((screen.getByLabelText('What changed') as HTMLInputElement).value).toBe(theirs.note ?? '')
        )
      }
    )
})

const DRAFT = {
  id: 'v1',
  document: 'terms-of-service',
  label: '1',
  requires_reacceptance: true,
  note: null,
  status: 'draft',
  effective_at: null,
  texts: [],
}

describe("a legal document's new text, saved twice before the page is read again", () => {
  test.prop([fc.boolean(), word], {
    examples: [
      [true, 'a'],
      [false, 'a'],
    ],
  })(
    'goes on from the text the first save made when its answer says which version that is, and is made again otherwise',
    async (tagged, typed) => {
      freshDom()
      let made = 0
      const sent = vi.fn(async () => {
        made++
        return new Response(JSON.stringify({ id: 't9', version: 'v1' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json', ...(tagged ? { ETag: `"t9-${made}"` } : {}) },
        })
      })
      vi.stubGlobal('fetch', besideReferences(sent))
      const version = { ...DRAFT, note: typed }
      render(
        <LegalVersionEditor
          version={version as never}
          etag='"v1"'
          texts={[] as never}
          languages={[...languages]}
          mayManage
        />
      )

      for (const turn of [1, 2]) {
        const save = screen.getAllByRole('button', { name: 'Save' })[0] as HTMLButtonElement
        await vi.waitFor(() => expect(save.disabled).toBe(false))
        fireEvent.click(save)
        await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(turn))
      }
      const [first, second] = calls(sent).map(([request]) => request as Request)
      expect([first.method, new URL(first.url).pathname]).toEqual(['POST', '/v0/document-texts/'])
      expect([second.method, new URL(second.url).pathname, second.headers.get('If-Match')]).toEqual(
        tagged ? ['PATCH', '/v0/document-texts/t9/', '"t9-1"'] : ['POST', '/v0/document-texts/', null]
      )
    }
  )
})

// Two languages whatever the bake has, so switching tabs is always possible.
const EDITED = ['en', 'tr']

describe("a legal document's editor", () => {
  test.prop([fc.boolean(), word])('is drawn on the server, which has no location to read', (mayManage, note) => {
    vi.stubGlobal('window', undefined)
    try {
      const version = { ...DRAFT, note } as never
      const drawn = renderToString(
        <LegalVersionEditor version={version} etag={null} texts={[]} languages={EDITED} mayManage={mayManage} />
      )
      expect(drawn).toContain('role="tab"')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test.prop([fc.constantFrom(...EDITED), fc.boolean()], {
    examples: [
      ['tr', false],
      ['tr', true],
    ],
  })(
    'opens the language tab asked for, and switches between writing and the preview',
    async (language, previewFirst) => {
      freshDom()
      render(
        <LegalVersionEditor version={DRAFT as never} etag='"v1"' texts={[] as never} languages={EDITED} mayManage />
      )

      const tabs = screen.getAllByRole('tab')
      await userEvent.click(tabs[EDITED.indexOf(language)])
      expect(tabs[EDITED.indexOf(language)].getAttribute('aria-selected')).toBe('true')
      const order = previewFirst ? ['Preview', 'Write'] : ['Write', 'Preview']
      for (const name of order) {
        await userEvent.click(screen.getByRole('button', { name }))
        expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true')
      }
    }
  )
})

describe("a legal document's variables", () => {
  test.prop([fc.boolean(), fc.boolean()])(
    'are offered above the text, and put into it, only to whoever may write it',
    async (mayManage, frozen) => {
      freshDom()
      answering(200)
      const variable = {
        name: 'company',
        label: 'Company name',
        snapshot: true,
        value: 'Acme Inc.',
        source: null,
        frozen_at: frozen ? '2026-05-01T09:30:00Z' : null,
      }
      const texts = [
        {
          text: {
            id: 't0',
            version: 'v1',
            language: languages[0],
            body: { format: 'tiptap', doc: doc('Hi') },
            variables: [variable],
            references: [],
          },
          etag: '"t0"',
        },
      ]
      const version = {
        id: 'v1',
        document: 'terms-of-service',
        label: '1',
        requires_reacceptance: true,
        note: null,
        status: 'draft',
        effective_at: null,
        texts: [],
      }
      render(
        <LegalVersionEditor
          version={version as never}
          etag='"v1"'
          texts={texts as never}
          languages={[...languages]}
          mayManage={mayManage}
        />
      )

      const shelf = screen.queryByRole('group', { name: 'Variables' })
      expect(shelf !== null).toBe(mayManage)
      if (!shelf) return
      const insert = within(shelf).getByRole('button', { name: 'Company name' })
      if (!insert) return
      const surface = await vi.waitFor(() => {
        const found = screen.getByRole('textbox', { name: `Text in ${languageName(languages[0])}` })
        expect(found.getAttribute('contenteditable')).toBe('true')
        return found
      })
      await userEvent.click(insert)
      await vi.waitFor(() => expect(surface.textContent).toContain('Acme Inc.'))
      // Past the pinned few, every variable is a click away.
      await userEvent.click(within(shelf).getByRole('button', { name: 'All variables' }))
      expect(await screen.findByRole('dialog')).toBeTruthy()
    }
  )
})

class SignalLess extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, { ...init, signal: undefined })
  }
}

describe('a document named in a legal text', () => {
  test.prop([word, word])('reads as it does now once picked, though the text was not saved yet', async (title, now) => {
    freshDom()
    const shows = [{ key: 'latest', label: 'Link' }]
    const kind = { kind: 'document', label: 'Document', shows }
    const answers: Record<string, unknown> = {
      '/v0/references/': [{ ...kind, mentions: [{ opens: '@', closes: null }], filters: [] }],
      '/v0/references/search/': { groups: [{ ...kind, results: [{ id: 'd1', text: title }], next: null }] },
    }
    // What is left: how the one picked is shown.
    const target = { shows: [{ ...shows[0], text: now, href: 'https://example.test/docs/legal/x' }] }
    vi.stubGlobal('fetch', async (request: Request) => json(200, answers[new URL(request.url).pathname] ?? target))
    // Node's Request refuses the signal jsdom makes, so the search would fail before it is asked.
    vi.stubGlobal('Request', SignalLess)
    render(
      <LegalVersionEditor
        version={DRAFT as never}
        etag='"v1"'
        texts={[] as never}
        languages={[...languages]}
        mayManage
      />
    )
    const surface = await screen.findByRole('textbox', { name: `Text in ${languageName(languages[0])}` })
    // The kinds are read as the editor opens, and typing means nothing before them.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
    // Tiptap leaves its editor on the element, which jsdom can't type into.
    const { view } = (surface as unknown as { editor: Editor }).editor
    act(() => view.dispatch(view.state.tr.insertText('@')))
    fireEvent.mouseDown(await screen.findByRole('option', { name: new RegExp(title) }))
    await vi.waitFor(() => expect(surface.querySelector('[data-reference]')?.textContent).toBe(now))
  })
})
{%- endif %}

describe('a rich text document', () => {
  test.prop([word, fc.boolean(), fc.option(fc.uuid(), { nil: null })])(
    'shows its text, takes an image only where it can upload one, and hands back what it holds',
    async (typed, editable, stored) => {
      freshDom()
      const onChange = vi.fn()
      const uploadImage = vi.fn(async () => (stored ? { id: stored, url: `https://api.example.test/${stored}` } : null))
      render(
        <RichTextEditor
          content={doc(typed)}
          label="Body"
          editable={editable}
          onChange={onChange}
          uploadImage={uploadImage}
        />
      )

      await vi.waitFor(() => expect(screen.getByRole('textbox', { name: 'Body' }).textContent).toBe(typed))
      if (!editable) {
        expect(screen.queryByLabelText('Add image')).toBeNull()
        return
      }
      fireEvent.change(screen.getByLabelText('Add image'), {
        target: { files: [new File(['x'], 'x.png', { type: 'image/png' })] },
      })
      await vi.waitFor(() => expect(uploadImage).toHaveBeenCalled())
      if (stored) await vi.waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain(stored))
      else expect(onChange).not.toHaveBeenCalled()
    }
  )

  test.prop([fc.uuid(), fc.constantFrom('', 'Our logo')])(
    'puts in an image picked from the library, named by its alt or else its name, with its actions at its foot',
    async (id, alt) => {
      freshDom()
      const onChange = vi.fn()
      const image = { id, name: 'logo.png', alt, url: `https://api.example.test/${id}` }
      render(
        <RichTextEditor
          content={doc('hello')}
          label="Body"
          onChange={onChange}
          pickImage={async () => ({ images: [image], pages: 1 })}
          actions={<button type="button">Save</button>}
        />
      )

      expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
      fireEvent.click(await screen.findByRole('button', { name: 'From library' }))
      fireEvent.click(await screen.findByRole('button', { name: 'logo.png' }))
      await vi.waitFor(() => expect(screen.getByRole('img', { name: alt || 'logo.png' })).toBeTruthy())
      expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain(id)
    }
  )
})

describe("a rich text document's toolbar", () => {
  // What each tool makes of a selected paragraph, in the document handed back.
  const MADE = {
    Bold: '"type":"bold"',
    Italic: '"type":"italic"',
    Code: '"type":"code"',
    'Heading 1': '"level":1',
    'Heading 2': '"level":2',
    'Heading 3': '"level":3',
    'Bulleted list': '"type":"bulletList"',
    'Numbered list': '"type":"orderedList"',
    Quote: '"type":"blockquote"',
    'Code block': '"type":"codeBlock"',
    Link: '"type":"link"',
  } as const
  const TOOLS = Object.keys(MADE) as (keyof typeof MADE)[]
  // What the link prompt answers: stop, take the link off, or this address.
  const answer = fc.constantFrom(null, '', 'https://example.test/')

  test.prop([fc.constantFrom(...TOOLS), word, answer], {
    // Every tool every run, and each answer the link prompt can give.
    examples: [
      ...TOOLS.map((name) => [name, 'hello', 'https://example.test/'] as [keyof typeof MADE, string, string | null]),
      ['Link', 'hello', null],
      ['Link', 'hello', ''],
    ],
  })('makes of the selection what the tool says, and shows itself on', async (name, typed, address) => {
    freshDom()
    const onChange = vi.fn()
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(address)
    render(<RichTextEditor content={doc(typed)} label="Body" onChange={onChange} />)
    const surface = await vi.waitFor(() => {
      const found = screen.getByRole('textbox', { name: 'Body' })
      expect(found.getAttribute('contenteditable')).toBe('true')
      return found
    })
    await userEvent.click(surface)
    const range = document.createRange()
    range.selectNodeContents(surface.querySelector('p')!)
    document.getSelection()!.removeAllRanges()
    document.getSelection()!.addRange(range)
    fireEvent(document, new Event('selectionchange'))

    await userEvent.click(screen.getByRole('button', { name }))

    // A link takes an address: none asked for, or an empty one, leaves the text as it was.
    if (name === 'Link' && !address) {
      expect(JSON.stringify(onChange.mock.lastCall?.[0] ?? {})).not.toContain(MADE.Link)
    } else {
      await vi.waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain(MADE[name]))
      await vi.waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true'))
    }
    prompt.mockRestore()
  })
})
{%- if cookiecutter.legal_documents != "excluded" %}

describe('a project with no legal documents', () => {
  test.prop([fc.constant(null)])(
    'shows no consent line, no legal links and no /docs/legal, but the cookie line',
    async () => {
      freshDom()
      const { LegalConsentNotice } = await import('@/components/app-legal/LegalConsentNotice')
      const { SiteFooter } = await import('@/components/app-legal/SiteFooter')
      const { default: LegalIndexPage } = await import('@/app/docs/legal/page')
      const { legalDocuments } = await import('@/lib/legalDocumentList')
      vi.mocked(legalDocuments).mockResolvedValueOnce([])

      const { container } = render(
        <>
          <LegalConsentNotice documents={[]} />
          <SiteFooter documents={[]} />
        </>
      )

      // What is stored is said whatever the documents: only the storage line is left.
      expect(container.querySelector('nav')).toBeNull()
      expect(Array.from(container.querySelectorAll('a')).map((link) => link.getAttribute('href'))).toEqual([
        '/docs/storage',
      ])
      await expect(LegalIndexPage()).rejects.toThrow(NOT_FOUND)
    }
  )
})
{%- endif %}
