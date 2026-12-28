import { AttachmentDetailsForm } from '@/components/app-admin/AttachmentDetailsForm'
import { AttachmentLibraries } from '@/components/app-admin/AttachmentLibraries'
import { DeleteAttachmentButton } from '@/components/app-admin/DeleteAttachmentButton'
import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { detailPage } from '@/components/app-admin/pages/detailPage'
{%- if cookiecutter.legal_documents != "excluded" %}
import { RowLink } from '@/components/app-admin/pages/fields'
{%- endif %}
import { TablePanel } from '@/components/app/TablePanel'

import type { Translate } from '@/i18n/config'
import { mayManageAttachments } from '@/lib/access'
import { attachmentUrl } from '@/lib/attachmentUrls'
import { fileSize, isImage } from '@/lib/attachments'

import { attachments, filesOrigin, inUse } from '../resource'
{%- if cookiecutter.legal_documents != "excluded" %}

// A document's text links to the version it belongs to, which is where the admin edits it.
const DOCUMENT_TEXT = 'documents.DocumentText'
{%- endif %}

/** One attached file: what it is, where it sits, what shows it and what happened to it; holders of the attachments
 *  permission rename it, move it between libraries, and delete it while nothing shows it. */
export default detailPage(attachments, {
  load: async ({ api, id, row }) => {
    const [{ data: libraries }, { data: history }, files] = await Promise.all([
      api.attachmentLibraries(),
      api.attachmentHistory(id),
      filesOrigin(),
    ])
{%- if cookiecutter.legal_documents != "excluded" %}
    const uses = await Promise.all(
      (row.uses ?? []).map(async (use) => {
        if (use.model !== DOCUMENT_TEXT) return { ...use, href: null }
        const { data: text } = await api.documentText(use.id)
        return { ...use, href: text ? `/documents/${text.version}` : null }
      })
    )
{%- else %}
    const uses = row.uses ?? []
{%- endif %}
    return { libraries: libraries ?? [], history: history?.results, files, uses }
  },
  actions: ({ me, id, etag, row }) =>
    mayManageAttachments(me) && row.unused_since !== null && <DeleteAttachmentButton id={id} etag={etag} />,
  main: ({ me, t, language, id, etag, row, more: { history, files, uses } }) => (
    <>
      {isImage(row.content_type) && (
        <div className="flex justify-center border border-border bg-card p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API at its own size. */}
          <img src={attachmentUrl(files, id)} alt={row.alt} className="max-h-96 max-w-full object-contain" />
        </div>
      )}
      <AttachmentDetailsForm id={id} etag={etag} name={row.name} alt={row.alt} mayChange={mayManageAttachments(me)} />
      <TablePanel title={t('auth:attachmentUsesTitle')}>
        <RowTable
          rows={uses}
          keyOf={(use) => `${use.model}:${use.id}:${use.field}`}
          empty={t('auth:attachmentUsesEmpty')}
          fields={[
            {
              label: t('auth:attachmentUsesColumnWhat'),
{%- if cookiecutter.legal_documents != "excluded" %}
              cell: (use) =>
                use.href ? (
                  <RowLink strong href={use.href}>
                    {t('auth:attachmentUsesDocumentText')}
                  </RowLink>
                ) : (
                  <span className="font-mono text-2xs">{`${use.model} ${use.id}`}</span>
                ),
{%- else %}
              cell: (use) => <span className="font-mono text-2xs">{`${use.model} ${use.id}`}</span>,
{%- endif %}
            },
            {
              label: t('auth:attachmentUsesColumnField'),
              className: 'font-mono text-2xs',
              cell: (use) => use.field,
            },
          ]}
          t={t}
        />
      </TablePanel>
      <HistoryTable events={history} words={historyWords(t)} t={t} language={language} />
    </>
  ),
  fields: (show, { t, language }) => [
    show.text('content_type', t('auth:attachmentType')),
    show.text(({ size }) => fileSize(size, language), t('auth:attachmentSize')),
    show.moment('created_at', t('auth:attachmentUploaded')),
    show.text((attachment) => inUse(attachment, show.at, t), t('auth:attachmentsColumnUse')),
  ],
  aside: ({ me, id, row, more }) => (
    <AttachmentLibraries
      id={id}
      holding={row.libraries}
      libraries={more.libraries}
      mayChange={mayManageAttachments(me)}
    />
  ),
})

const historyWords = (t: Translate) => ({
  title: t('auth:attachmentHistoryTitle'),
  empty: t('auth:attachmentHistoryEmpty'),
  insert: t('auth:attachmentHistoryInsert'),
  update: t('auth:attachmentHistoryUpdate'),
  delete: t('auth:attachmentHistoryDelete'),
})
