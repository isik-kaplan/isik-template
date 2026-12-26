'use client'

import { useRouter } from 'next/navigation'

import { useCallback, useEffect, useRef, useState } from 'react'

import { RichTextEditor } from '@/components/app/RichTextEditor'
import type { RichTextVariable } from '@/components/app/VariableChip'
import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/base/dialog'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/base/tabs'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { attachmentUrl } from '@/lib/attachmentUrls'
import { languageName } from '@/lib/languageName'
{%- if cookiecutter.offline != "excluded" %}
import { useStaffEdit } from '@/lib/useStaffEdit'
{%- else %}
import { useAPISubmit } from '@/lib/submit'
{%- endif %}

import { type ApiType, type VersionedHeaders, etagOf } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { emptyRichText, isRichText } from '@isikk/core/richtext'
import type { ResolvedReference } from '@isikk/core/richtext/references'
import type { Editor, JSONContent } from '@tiptap/core'

// The libraries the text's field takes from (apps.attachments.libraries); uploads go into the first.
const TEXT_LIBRARIES = ['legal', 'shared']

// The field every text is written in, as the API names one.
const TEXT_FIELD = 'documents.DocumentText.body'

type Version = ApiType<'DocumentVersion'>
type Text = ApiType<'DocumentText'>

/** A datetime-local input's value, in the browser's zone, for an ISO instant. */
function localInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

// Each language's saved text, or an empty document where it has none.
function docOf(body: unknown): JSONContent {
  return isRichText(body, 'tiptap') ? body.doc : emptyRichText('tiptap').doc
}

function docsOf(languages: string[], texts: { text: Text }[]): Record<string, JSONContent> {
  return Object.fromEntries(
    languages.map((language) => [language, docOf(texts.find((entry) => entry.text.language === language)?.text.body)])
  )
}

/** A version's texts, a tab per language over a page each, and the version itself beside them; while a draft, the
 *  permission's holders save, publish or delete it. */
export function LegalVersionEditor({
  version,
  etag,
  texts,
  languages,
  mayManage,
{%- if cookiecutter.offline != "excluded" %}
  title = version.document,
{%- endif %}
}: {
{%- if cookiecutter.offline != "excluded" %}
  // The document's own; its slug names it without.
  title?: string
{%- endif %}
  version: Version
  etag: string | null
  texts: { text: Text; etag: string | null }[]
  languages: string[]
  mayManage: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
{%- if cookiecutter.offline == "excluded" %}
  const { isSubmitting, submit } = useAPISubmit()
{%- endif %}
  const saving = useIdempotencyKey()
  const publishing = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const uploading = useIdempotencyKey()
  const api = () => createApi(apiOrigin())
  const byLanguage = Object.fromEntries(texts.map((entry) => [entry.text.language, entry]))
  // Every text of a version names the same variables, so any saved one says what they are.
  const variables = (texts.find((entry) => entry.text.variables?.length)?.text.variables ?? []) as RichTextVariable[]
  // What the texts name, as saved, and what was put in since.
  const [named, setNamed] = useState<ResolvedReference[]>([])
  const references = {
    find: createApi(apiOrigin()).references(TEXT_FIELD),
    resolved: [...texts.flatMap((entry) => entry.text.references), ...named],
    onNamed: (reference: ResolvedReference) => setNamed((current) => [...current, reference]),
  }
  const [writing, setWriting] = useState(languages[0])
  const editors = useRef<Record<string, Editor>>({})
  const [docs, setDocs] = useState<Record<string, JSONContent>>(() => docsOf(languages, texts))
  const [markdown, setMarkdown] = useState<Record<string, string>>({})
  // The language whose Markdown import is open, shut once what it read is saved.
  const [importing, setImporting] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [note, setNote] = useState(version.note ?? '')
  const [effectiveAt, setEffectiveAt] = useState(localInput(version.effective_at))
  const [reaccept, setReaccept] = useState(version.requires_reacceptance)
  // What was changed since it was saved: a language's text, or the version's own details. Publishing waits for it, as a
  // published version can't change and what wasn't saved would be left out of it.
  const [unsaved, setUnsaved] = useState<Record<string, boolean>>({})
  const mark = (what: string, changed: boolean) => setUnsaved((current) => ({ ...current, [what]: changed }))
  const isUnsaved = Object.values(unsaved).some(Boolean)
  // Each text as this page's own last save left it, so a save made before the refresh lands goes on from there
  // rather than creating it again or sending the etag it had before.
  const saved = useRef<Record<string, { id: string; etag: string }>>({})
  // The version's own, likewise.
  const savedVersion = useRef<string | null>(null)
  const versionEtag = () => savedVersion.current ?? etag
{%- if cookiecutter.offline != "excluded" %}
  // A change left on the device moves its row on once sent, past the version this page knew.
  const { isSubmitting, submit, save, waiting } = useStaffEdit(
    [
      { model: 'document-versions', id: version.id },
      ...texts.map(({ text }) => ({ model: 'document-texts' as const, id: text.id })),
    ],
    () => {
      saved.current = {}
      savedVersion.current = null
      router.refresh()
    }
  )
{%- endif %}
  const remember =
    (language: string) =>
    <A extends { data?: { id: string }; response: Response }>(answer: A) => {
      const saidEtag = etagOf(answer.response)
      if (answer.data && saidEtag) saved.current[language] = { id: answer.data.id, etag: saidEtag }
      return answer
    }

  // Set when somebody else changed the version: the next texts the page brings replace what is open, so a save goes
  // on from theirs rather than over it. Their own saves never do, so nothing typed meanwhile is lost.
  const reloading = useRef(false)
  const reloadOnStale = () => {
    reloading.current = true
    router.refresh()
  }
  useEffect(() => {
    if (!reloading.current) return
    reloading.current = false
    saved.current = {}
    savedVersion.current = null
    const fresh = docsOf(languages, texts)
    setDocs(fresh)
    for (const [language, open] of Object.entries(editors.current)) open.commands.setContent(fresh[language])
    setNote(version.note ?? '')
    setEffectiveAt(localInput(version.effective_at))
    setReaccept(version.requires_reacceptance)
    // After the editors took theirs, which each said was a change.
    setUnsaved({})
  }, [etag, texts, languages, version])
  const settled = {
    success: t('auth:documentsSaved'),
    failure: t('auth:documentsSaveError'),
    onStale: reloadOnStale,
  }
  const refreshed = (key: { used: () => void }) => () => {
    key.used()
    router.refresh()
  }

  // Into the text's own library, for its own field; the same file sent again after a lost answer is one upload.
  async function uploadImage(file: File) {
    const into = { libraries: [TEXT_LIBRARIES[0]], field: TEXT_FIELD }
    const key = uploading.keyFor({ name: file.name, size: file.size, modified: file.lastModified })
    const { data } = await api().uploadAttachment(file, into, key)
    if (!data) return null
    uploading.used()
    return { id: data.id, url: attachmentUrl(apiOrigin(), data.id) }
  }
  // The libraries a legal text may show images from (DocumentText.body's), so a pick is never refused on save.
  const findLibraryImages = useCallback(async (search: string, page: number) => {
    const { data } = await createApi(apiOrigin()).attachments({
      content_type: 'image/*',
      search: search || undefined,
      page,
    })
    const images = (data?.results ?? [])
      .filter((attachment) => attachment.libraries.some((library) => TEXT_LIBRARIES.includes(library)))
      .map((attachment) => ({ ...attachment, url: attachmentUrl(apiOrigin(), attachment.id) }))
    return { images, pages: data?.total_pages ?? 0 }
  }, [])

  async function saveText(language: string, changes: { body: unknown } | { markdown: string }) {
    // What the server read from Markdown goes into the editor, which a save of their own never remounts.
    const took = <A extends { data?: { id: string; body?: unknown }; response: Response }>(answer: A) => {
      if ('markdown' in changes && answer.data) {
        const doc = docOf(answer.data.body)
        setDocs((current) => ({ ...current, [language]: doc }))
        editors.current[language]?.commands.setContent(doc)
        mark(language, false)
      }
      return remember(language)(answer)
    }
    // From here on, so what is typed while the save is under way still counts.
    if ('body' in changes) mark(language, false)
    const known = byLanguage[language]
    const existing = saved.current[language] ?? (known && { id: known.text.id, etag: known.etag })
    const created = { version: version.id, language: language as Text['language'], ...changes }
    const update = (headers: VersionedHeaders) =>
      api()
        .updateDocumentText(existing.id, changes, { ...headers, ...saving.headerFor(changes) })
        .then(took)
    const create = () => api().createDocumentText(created, saving.keyFor(created)).then(took)
    const said = { ...settled, onSuccess: refreshed(saving) }
    const direct = () => (existing ? submit(update, { ...said, etag: existing.etag }) : submit(create, said))
{%- if cookiecutter.offline != "excluded" %}
    // Only a text somebody wrote here can wait: the server alone reads Markdown, or starts a text.
    const edit = existing &&
      known &&
      'body' in changes && {
        model: 'document-texts' as const,
        id: existing.id,
        changes: { body: changes.body as Text['body'] },
        row: known.text,
        etag: existing.etag,
        label: t('auth:offlineChangeText', { title, label: version.label, language: languageName(language) }),
      }
    const isSaved = edit ? await save(edit, update, said) : await direct()
{%- else %}
    const isSaved = await direct()
{%- endif %}
    if (!isSaved && 'body' in changes) mark(language, true)
    return isSaved
  }

  async function saveVersion() {
    const changes = {
      note,
      // Written as the API writes it.
      effective_at: effectiveAt ? new Date(effectiveAt).toISOString().replace('.000Z', 'Z') : null,
      requires_reacceptance: reaccept,
    }
    mark('version', false)
    const update = (headers: VersionedHeaders) =>
      api()
        .updateDocumentVersion(version.id, changes, { ...headers, ...saving.headerFor(changes) })
        .then((answer) => {
          savedVersion.current = etagOf(answer.response) ?? savedVersion.current
          return answer
        })
    const said = { ...settled, onSuccess: refreshed(saving) }
{%- if cookiecutter.offline != "excluded" %}
    const changed = {
      ...(note !== (version.note ?? '') && { note }),
      ...(effectiveAt !== localInput(version.effective_at) && { effective_at: changes.effective_at }),
      ...(reaccept !== version.requires_reacceptance && { requires_reacceptance: reaccept }),
    }
    const label = t('auth:offlineChangeVersion', { title, label: version.label })
    const isSaved = await save(
      { model: 'document-versions', id: version.id, changes: changed, row: version, etag: versionEtag(), label },
      update,
      said
    )
{%- else %}
    const isSaved = await submit(update, { ...said, etag: versionEtag() })
{%- endif %}
    if (!isSaved) mark('version', true)
  }
{% if cookiecutter.offline != "excluded" %}
  // Published without it, the waiting change would be refused once it is sent.
  const heldBack = waiting ? t('auth:offlinePublishWaits') : null
  const publishWaits = isUnsaved ? t('auth:documentsPublishWaits') : heldBack
{%- else %}
  const publishWaits = isUnsaved ? t('auth:documentsPublishWaits') : null
{%- endif %}

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Tabs value={writing} onValueChange={(value) => setWriting(value as string)} className="min-w-0 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            {languages.map((language) => (
              <TabsTrigger key={language} value={language}>
                {languageName(language)}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* Only where there is something to write: read only, the text already shows as it reads. */}
          {mayManage && (
            <div role="group" aria-label={t('auth:documentsViewLabel')} className="flex border border-border">
              {[false, true].map((preview) => (
                <Button
                  key={String(preview)}
                  variant={previewing === preview ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={previewing === preview}
                  onClick={() => setPreviewing(preview)}
                >
                  {preview ? t('auth:documentsPreview') : t('auth:documentsWrite')}
                </Button>
              ))}
            </div>
          )}
        </div>
        {languages.map((language) => (
          // Kept mounted, so switching tabs keeps each text's unsaved changes and its undo history.
          <TabsContent key={language} value={language} keepMounted>
            {/* Mounted afresh each time, so it shows the text as it stands, unsaved changes and all, in the editor's
                place and at its width. */}
            {previewing && (
              <RichTextEditor
                content={docs[language]}
                editable={false}
                label={t('auth:documentsPreviewLabel', { language: languageName(language) })}
                variables={variables}
                references={references}
              />
            )}
            {/* Hidden rather than unmounted, so the undo history outlasts a look at the preview. */}
            <div hidden={previewing}>
              <RichTextEditor
                content={docs[language]}
                editable={mayManage}
                label={t('auth:documentsTextLabel', { language: languageName(language) })}
                onChange={(doc) => {
                  setDocs((current) => ({ ...current, [language]: doc }))
                  mark(language, true)
                }}
                uploadImage={mayManage ? uploadImage : undefined}
                pickImage={mayManage ? findLibraryImages : undefined}
                variables={mayManage ? variables : undefined}
                references={references}
                onReady={
                  mayManage
                    ? (editor) => {
                        editors.current[language] = editor
                      }
                    : undefined
                }
                actions={
                  mayManage && (
                    <>
                      <Dialog
                        open={importing === language}
                        onOpenChange={(open) => setImporting(open ? language : null)}
                      >
                        <DialogTrigger render={<Button variant="ghost" size="sm" />}>
                          {t('auth:documentsImportOpen')}
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>{t('auth:documentsImportOpen')}</DialogTitle>
                          </DialogHeader>
                          <Label htmlFor={`markdown_${language}`}>
                            {t('auth:documentsImportLabel', { language: languageName(language) })}
                          </Label>
                          <textarea
                            id={`markdown_${language}`}
                            className="min-h-48 border border-border bg-transparent p-3 font-mono text-sm"
                            value={markdown[language] ?? ''}
                            onChange={(event) =>
                              setMarkdown((current) => ({ ...current, [language]: event.target.value }))
                            }
                          />
                          <DialogFooter>
                            <Button
                              disabled={isSubmitting || !markdown[language]?.trim()}
                              onClick={async () => {
                                if (await saveText(language, { markdown: markdown[language] })) setImporting(null)
                              }}
                            >
                              {t('auth:documentsImport')}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => void saveText(language, { body: { format: 'tiptap', doc: docs[language] } })}
                      >
                        {t('auth:documentsSave')}
                      </Button>
                    </>
                  )
                }
              />
            </div>
          </TabsContent>
        ))}
      </Tabs>
      <div className="flex flex-col gap-6 self-start">
        <aside
          aria-label={t('auth:documentsVersionPanel')}
          className="flex flex-col gap-4 self-start border border-border bg-card p-4"
        >
          <h2 className="font-heading text-sm font-semibold">{t('auth:documentsVersionPanel')}</h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="version_note">{t('auth:documentsNoteLabel')}</Label>
            <Input
              id="version_note"
              value={note}
              disabled={!mayManage}
              onChange={(event) => {
                setNote(event.target.value)
                mark('version', true)
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="version_effective_at">{t('auth:documentsEffectiveAtLabel')}</Label>
            <Input
              id="version_effective_at"
              type="datetime-local"
              value={effectiveAt}
              disabled={!mayManage}
              onChange={(event) => {
                setEffectiveAt(event.target.value)
                mark('version', true)
              }}
            />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={reaccept}
              disabled={!mayManage}
              onChange={(event) => {
                setReaccept(event.target.checked)
                mark('version', true)
              }}
            />
            {t('auth:documentsReacceptanceField')}
          </label>
          {mayManage && (
            <>
              <Button variant="outline" disabled={isSubmitting} onClick={() => void saveVersion()}>
                {t('auth:documentsSave')}
              </Button>
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <Button
                  disabled={isSubmitting || texts.length === 0 || publishWaits !== null}
                  aria-describedby={publishWaits ? 'publish_waits' : undefined}
                  onClick={() =>
                    submit(
                      (headers) =>
                        api().publishDocumentVersion(version.id, { ...headers, ...publishing.headerFor(null) }),
                      {
                        success: t('auth:documentsPublished'),
                        failure: t('auth:documentsPublishError'),
                        etag: versionEtag(),
                        onStale: reloadOnStale,
                        onSuccess: refreshed(publishing),
                      }
                    )
                  }
                >
                  {t('auth:documentsPublish')}
                </Button>
                {publishWaits && (
                  <p id="publish_waits" className="text-xs text-muted-foreground">
                    {publishWaits}
                  </p>
                )}
                <Button
                  variant="destructive"
                  disabled={isSubmitting}
                  onClick={() =>
                    submit(
                      (headers) => api().deleteDocumentVersion(version.id, { ...headers, ...deleting.headerFor(null) }),
                      {
                        success: t('auth:documentsDeleted'),
                        failure: t('auth:documentsDeleteError'),
                        etag: versionEtag(),
                        leavesOnSuccess: true,
                        onStale: reloadOnStale,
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
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
