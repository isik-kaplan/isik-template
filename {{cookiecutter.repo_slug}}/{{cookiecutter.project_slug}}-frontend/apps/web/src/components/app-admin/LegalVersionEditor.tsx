'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { RichTextEditor } from '@/components/app/RichTextEditor'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { attachmentUrl } from '@/lib/attachmentUrls'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { emptyRichText, isRichText } from '@isikk/core/richtext'
import type { JSONContent } from '@tiptap/core'

type Version = ApiType<'LegalDocumentVersion'>
type Text = ApiType<'LegalDocumentText'>

/** A datetime-local input's value, in the browser's zone, for an ISO instant. */
function localInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** A version's texts, one editor per language; while a draft, the permission's holders save, publish or delete it. */
export function LegalVersionEditor({
  version,
  etag,
  texts,
  languages,
  mayManage,
}: {
  version: Version
  etag: string | null
  texts: { text: Text; etag: string | null }[]
  languages: string[]
  mayManage: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const publishing = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const api = () => createApi(apiOrigin())
  const byLanguage = Object.fromEntries(texts.map((entry) => [entry.text.language, entry]))
  const [docs, setDocs] = useState<Record<string, JSONContent>>(() =>
    Object.fromEntries(
      languages.map((language) => {
        const body = byLanguage[language]?.text.body
        return [language, isRichText(body, 'tiptap') ? body.doc : emptyRichText('tiptap').doc]
      })
    )
  )
  const [markdown, setMarkdown] = useState<Record<string, string>>({})
  const [note, setNote] = useState(version.note ?? '')
  const [effectiveAt, setEffectiveAt] = useState(localInput(version.effective_at))
  const settled = {
    success: t('auth:documentsSaved'),
    failure: t('auth:documentsSaveError'),
    onStale: () => router.refresh(),
  }
  const refreshed = (key: { used: () => void }) => () => {
    key.used()
    router.refresh()
  }

  async function uploadImage(file: File) {
    const { data } = await api().uploadAttachment(file)
    return data ? { id: data.id, url: attachmentUrl(apiOrigin(), data.id) } : null
  }

  async function saveText(language: string, changes: { body: unknown } | { markdown: string }) {
    const existing = byLanguage[language]
    if (existing) {
      await submit(
        (headers) =>
          api().updateLegalDocumentText(existing.text.id, changes, { ...headers, ...saving.headerFor(changes) }),
        { ...settled, etag: existing.etag, onSuccess: refreshed(saving) }
      )
    } else {
      const created = { version: version.id, language: language as Text['language'], ...changes }
      await submit(() => api().createLegalDocumentText(created, saving.keyFor(created)), {
        ...settled,
        onSuccess: refreshed(saving),
      })
    }
  }

  async function saveVersion() {
    const changes = { note, effective_at: effectiveAt ? new Date(effectiveAt).toISOString() : null }
    await submit(
      (headers) => api().updateLegalDocumentVersion(version.id, changes, { ...headers, ...saving.headerFor(changes) }),
      { ...settled, etag, onSuccess: refreshed(saving) }
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="version_note">{t('auth:documentsNoteLabel')}</Label>
          <Input
            id="version_note"
            value={note}
            disabled={!mayManage}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="version_effective_at">{t('auth:documentsEffectiveAtLabel')}</Label>
          <Input
            id="version_effective_at"
            type="datetime-local"
            value={effectiveAt}
            disabled={!mayManage}
            onChange={(event) => setEffectiveAt(event.target.value)}
          />
        </div>
        {mayManage && (
          <div>
            <Button variant="outline" disabled={isSubmitting} onClick={() => void saveVersion()}>
              {t('auth:documentsSave')}
            </Button>
          </div>
        )}
      </div>
      {languages.map((language) => (
        <section key={language} className="flex flex-col gap-3" aria-label={t('auth:documentsTextLabel', { language })}>
          <h2 className="font-semibold">{t('auth:documentsTextLabel', { language })}</h2>
          <RichTextEditor
            content={docs[language]}
            editable={mayManage}
            label={t('auth:documentsTextLabel', { language })}
            onChange={(doc) => setDocs((current) => ({ ...current, [language]: doc }))}
            uploadImage={mayManage ? uploadImage : undefined}
          />
          {mayManage && (
            <>
              <div>
                <Button
                  disabled={isSubmitting}
                  onClick={() => void saveText(language, { body: { format: 'tiptap', doc: docs[language] } })}
                >
                  {t('auth:documentsSave')}
                </Button>
              </div>
              <Label htmlFor={`markdown_${language}`}>{t('auth:documentsImportLabel', { language })}</Label>
              <textarea
                id={`markdown_${language}`}
                className="min-h-24 rounded-md border border-border bg-transparent p-3 font-mono text-sm"
                value={markdown[language] ?? ''}
                onChange={(event) => setMarkdown((current) => ({ ...current, [language]: event.target.value }))}
              />
              <div>
                <Button
                  variant="outline"
                  disabled={isSubmitting || !markdown[language]?.trim()}
                  onClick={() => void saveText(language, { markdown: markdown[language] })}
                >
                  {t('auth:documentsImport')}
                </Button>
              </div>
            </>
          )}
        </section>
      ))}
      {mayManage && (
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={isSubmitting || texts.length === 0}
            onClick={() =>
              submit(
                (headers) =>
                  api().publishLegalDocumentVersion(version.id, { ...headers, ...publishing.headerFor(null) }),
                {
                  success: t('auth:documentsPublished'),
                  failure: t('auth:documentsPublishError'),
                  etag,
                  onStale: () => router.refresh(),
                  onSuccess: refreshed(publishing),
                }
              )
            }
          >
            {t('auth:documentsPublish')}
          </Button>
          <Button
            variant="destructive"
            disabled={isSubmitting}
            onClick={() =>
              submit(
                (headers) => api().deleteLegalDocumentVersion(version.id, { ...headers, ...deleting.headerFor(null) }),
                {
                  success: t('auth:documentsDeleted'),
                  failure: t('auth:documentsDeleteError'),
                  etag,
                  leavesOnSuccess: true,
                  onStale: () => router.refresh(),
                  onSuccess: () => {
                    deleting.used()
                    router.push('/documents')
                  },
                }
              )
            }
          >
            {t('auth:documentsDelete')}
          </Button>
        </div>
      )}
    </div>
  )
}
