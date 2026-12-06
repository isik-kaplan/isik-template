import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
import { NewDraftButton } from '@/components/app-admin/NewDraftButton'
import { RichTextEditor } from '@/components/app/RichTextEditor'

import { languages } from '@/i18n/config'

import { freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const answering = (status: number, body: unknown = {}) => {
  const sent = vi.fn(async () => json(status, body))
  vi.stubGlobal('fetch', sent)
  return sent
}

const word = fc.stringMatching(/^[a-z]{1,8}$/)
const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })

describe('a new draft', () => {
  test.prop([fc.option(fc.integer({ min: 1, max: 99 }), { nil: null }), fc.constantFrom(201, 400)])(
    'is started from the version given, else empty, and opened once it exists',
    async (fromVersion, status) => {
      freshDom()
      const sent = answering(status, { id: 'v9' })
      render(<NewDraftButton document="terms-of-service" fromVersion={fromVersion} />)

      fireEvent.click(screen.getByRole('button', { name: 'New draft' }))
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      const expected =
        fromVersion === null
          ? { document: 'terms-of-service' }
          : { document: 'terms-of-service', from_version: fromVersion }
      expect(await request.json()).toEqual(expected)
      if (status === 201) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/documents/v9'))
      else await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
    }
  )
})

const written = fc.subarray([...languages])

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
    ])(
      `is changed only by whoever may, each act sent where it belongs: ${act}`,
      async (languagesWritten, typed, status, note, date) => {
        const mayManage = act !== 'nothing'
        freshDom()
        const texts = languagesWritten.map((language, index) => ({
          text: { id: `t${index}`, version: 'v1', language, body: { format: 'tiptap', doc: doc(typed) } },
          etag: `"t${index}"`,
        }))
        const version = {
          id: 'v1',
          document: 'terms-of-service',
          number: 1,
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
        render(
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
        fireEvent.change(screen.getByLabelText('What changed'), { target: { value: typed } })
        fireEvent.change(screen.getByLabelText(/In force from/), { target: { value: date } })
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
          fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
          await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(2))
          const saved = calls(sent)[1][0] as Request
          expect(JSON.stringify(await saved.json())).toContain('"attachment":"a1"')
          return
        }
        if (act === 'save text') fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1])
        if (act === 'read markdown') {
          fireEvent.change(screen.getByLabelText(`Or read Markdown into the ${first} text`), {
            target: { value: typed },
          })
          fireEvent.click(screen.getAllByRole('button', { name: 'Read Markdown' })[0])
        }
        if (act === 'save version') fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0])
        if (act === 'publish') {
          if (texts.length === 0) {
            expect(screen.getByRole('button', { name: 'Publish' }).hasAttribute('disabled')).toBe(true)
            return
          }
          fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
        }
        if (act === 'delete') fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        const path = new URL(request.url).pathname
        const existing = texts.find(({ text }) => text.language === first)
        const where = {
          'save text': existing ? `/v0/legal-document-texts/${existing.text.id}/` : '/v0/legal-document-texts/',
          'read markdown': existing ? `/v0/legal-document-texts/${existing.text.id}/` : '/v0/legal-document-texts/',
          'save version': '/v0/legal-document-versions/v1/',
          publish: '/v0/legal-document-versions/v1/publish/',
          delete: '/v0/legal-document-versions/v1/',
        }[act]
        expect(path).toBe(where)
        expect(request.headers.get('Idempotency-Key')).toBeTruthy()
        if (act === 'save version')
          expect((await request.clone().json()).effective_at).toBe(date ? new Date(date).toISOString() : null)
        if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      }
    )
})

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
})

describe('a project with no legal documents', () => {
  test.prop([fc.constant(null)])('shows no consent line, no footer and no /legal', async () => {
    freshDom()
    vi.resetModules()
    vi.doMock('@/legal/documents.json', () => ({ default: { documents: [] } }))
    const { LegalConsentNotice } = await import('@/components/app-legal/LegalConsentNotice')
    const { SiteFooter } = await import('@/components/app-legal/SiteFooter')
    const { default: LegalIndexPage } = await import('@/app/legal/page')

    const { container } = render(
      <>
        <LegalConsentNotice />
        <SiteFooter />
      </>
    )

    expect(container.innerHTML).toBe('')
    expect(() => LegalIndexPage()).toThrow()
    vi.doUnmock('@/legal/documents.json')
  })
})
