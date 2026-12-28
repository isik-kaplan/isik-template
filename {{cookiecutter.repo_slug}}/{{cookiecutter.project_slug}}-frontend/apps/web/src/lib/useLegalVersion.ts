'use client'

import { useRouter } from 'next/navigation'

import { useCallback, useEffect, useRef, useState } from 'react'

import type { RichTextVariable } from '@/components/app/VariableChip'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { attachmentUrl } from '@/lib/attachmentUrls'
{%- if cookiecutter.offline != "excluded" %}
import { languageName } from '@/lib/languageName'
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

export type EditedVersion = {
{%- if cookiecutter.offline != "excluded" %}
  // The document's own; its slug names it without.
  title?: string
{%- endif %}
  version: Version
  etag: string | null
  texts: { text: Text; etag: string | null }[]
  languages: string[]
}

/** Writing a version of a document: its text in each language and its own details, what of them isn't saved yet, and
 *  saving, publishing and deleting it. */
export function useLegalVersion({ {% if cookiecutter.offline != "excluded" %}title, {% endif %}version, etag, texts, languages }: EditedVersion) {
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
    // Drawn on the server first, which has no location to read and asks nothing: any address does there.
    find: createApi(typeof window === 'undefined' ? 'http://server.invalid' : apiOrigin()).references(TEXT_FIELD),
    resolved: [...texts.flatMap((entry) => entry.text.references), ...named],
    onNamed: (reference: ResolvedReference) => setNamed((current) => [...current, reference]),
  }
  const editors = useRef<Record<string, Editor>>({})
  const [docs, setDocs] = useState<Record<string, JSONContent>>(() => docsOf(languages, texts))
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
        label: t('auth:offlineChangeText', {
          title: title ?? version.document,
          label: version.label,
          language: languageName(language),
        }),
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
    const label = t('auth:offlineChangeVersion', { title: title ?? version.document, label: version.label })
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

  const publish = () =>
    submit((headers) => api().publishDocumentVersion(version.id, { ...headers, ...publishing.headerFor(null) }), {
      success: t('auth:documentsPublished'),
      failure: t('auth:documentsPublishError'),
      etag: versionEtag(),
      onStale: reloadOnStale,
      onSuccess: refreshed(publishing),
    })

  const remove = () =>
    submit((headers) => api().deleteDocumentVersion(version.id, { ...headers, ...deleting.headerFor(null) }), {
      success: t('auth:documentsDeleted'),
      failure: t('auth:documentsDeleteError'),
      etag: versionEtag(),
      leavesOnSuccess: true,
      onStale: reloadOnStale,
      onSuccess: () => {
        deleting.used()
        router.push('/documents')
      },
    })

  /** Changes one of the version's own details, which then waits to be saved. */
  const detail =
    <Value>(set: (value: Value) => void) =>
    (value: Value) => {
      set(value)
      mark('version', true)
    }

  return {
    isSubmitting,
    variables,
    references,
    docs,
    /** A text as it's typed. */
    write: (language: string, doc: JSONContent) => {
      setDocs((current) => ({ ...current, [language]: doc }))
      mark(language, true)
    },
    holdEditor: (language: string, editor: Editor) => {
      editors.current[language] = editor
    },
    uploadImage,
    findLibraryImages,
    saveText,
    note,
    setNote: detail(setNote),
    effectiveAt,
    setEffectiveAt: detail(setEffectiveAt),
    reaccept,
    setReaccept: detail(setReaccept),
    saveVersion,
    /** Why it can't be published yet, if it can't. */
    publishWaits,
    publish,
    remove,
  }
}
