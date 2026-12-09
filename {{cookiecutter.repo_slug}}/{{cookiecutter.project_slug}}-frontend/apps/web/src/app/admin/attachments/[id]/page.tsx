import { headers } from 'next/headers'
{%- if cookiecutter.legal_documents != "excluded" %}
import Link from 'next/link'
{%- endif %}
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { AttachmentDetailsForm } from '@/components/app-admin/AttachmentDetailsForm'
import { AttachmentLibraries } from '@/components/app-admin/AttachmentLibraries'
import { DeleteAttachmentButton } from '@/components/app-admin/DeleteAttachmentButton'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayManageAttachments, maySeeAttachments } from '@/lib/access'
import { attachmentUrl } from '@/lib/attachmentUrls'
import { fileSize, isImage } from '@/lib/attachments'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'
{%- if cookiecutter.legal_documents != "excluded" %}

// A document's text links to the version it belongs to, which is where the admin edits it.
const DOCUMENT_TEXT = 'documents.DocumentText'
{%- endif %}

/** One attached file: what it is, where it sits, what shows it and what happened to it; holders of the attachments
 *  permission rename it, move it between libraries, and delete it while nothing shows it. */
export default async function AttachmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeAttachments(me)) notFound()
  const read = await api.attachment(id)
  const attachment = read.data
  if (!attachment) notFound()
  const etag = etagOf(read.response)
  const { t, i18n } = await sUseTranslation(['auth'])
  const [{ data: libraries }, { data: history }] = await Promise.all([
    api.attachmentLibraries(),
    api.attachmentHistory(id),
  ])
  // A history that answered nothing lists nothing, rather than failing the page.
  const events = history?.results ?? []
{%- if cookiecutter.legal_documents != "excluded" %}
  const uses = await Promise.all(
    (attachment.uses ?? []).map(async (use) => {
      if (use.model !== DOCUMENT_TEXT) return { ...use, href: null }
      const { data: text } = await api.documentText(use.id)
      return { ...use, href: text ? `/documents/${text.version}` : null }
    })
  )
{%- else %}
  const uses = attachment.uses ?? []
{%- endif %}
  const files = siblingOrigin(requestOrigin(await headers()), 'api')
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const manages = mayManageAttachments(me)
  const back = { href: '/attachments', label: t('auth:attachmentsBack') }
  // Spelled out: i18next-parser only finds a literal key.
  const actions: Record<string, string> = {
    insert: t('auth:attachmentHistoryInsert'),
    update: t('auth:attachmentHistoryUpdate'),
    delete: t('auth:attachmentHistoryDelete'),
  }

  return (
    <AdminPage
      title={attachment.name}
      back={back}
      actions={manages && attachment.unused_since !== null && <DeleteAttachmentButton id={id} etag={etag} />}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {isImage(attachment.content_type) && (
            <div className="flex justify-center border border-border bg-card p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- served by the API at its own size. */}
              <img src={attachmentUrl(files, id)} alt={attachment.alt} className="max-h-96 max-w-full object-contain" />
            </div>
          )}
          <AttachmentDetailsForm id={id} etag={etag} name={attachment.name} alt={attachment.alt} mayChange={manages} />
          <TablePanel title={t('auth:attachmentUsesTitle')}>
            <ListTable rows={uses.length} empty={t('auth:attachmentUsesEmpty')}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('auth:attachmentUsesColumnWhat')}</TableHead>
                  <TableHead>{t('auth:attachmentUsesColumnField')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {uses.map((use) => (
                  <TableRow key={`${use.model}:${use.id}:${use.field}`}>
                    <TableCell>
{%- if cookiecutter.legal_documents != "excluded" %}
                      {use.href ? (
                        <Link href={use.href} className="font-medium hover:underline">
                          {t('auth:attachmentUsesDocumentText')}
                        </Link>
                      ) : (
                        <span className="font-mono text-2xs">{`${use.model} ${use.id}`}</span>
                      )}
{%- else %}
                      <span className="font-mono text-2xs">{`${use.model} ${use.id}`}</span>
{%- endif %}
                    </TableCell>
                    <TableCell className="font-mono text-2xs">{use.field}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
          </TablePanel>
          <TablePanel title={t('auth:attachmentHistoryTitle')}>
            <ListTable rows={events.length} empty={t('auth:attachmentHistoryEmpty')}>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.event_id}>
                    <TableCell className="font-medium">{actions[event.action] ?? event.action}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {Object.keys((event.changes ?? {}) as Record<string, unknown>).join(', ')}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {when.format(new Date(event.event_created_at))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
          </TablePanel>
        </div>
        <div className="flex flex-col gap-6">
          <DetailPanel>
            <DetailRow label={t('auth:attachmentType')}>{attachment.content_type}</DetailRow>
            <DetailRow label={t('auth:attachmentSize')}>{fileSize(attachment.size, i18n.language)}</DetailRow>
            <DetailRow label={t('auth:attachmentUploaded')}>{when.format(new Date(attachment.created_at))}</DetailRow>
            <DetailRow label={t('auth:attachmentsColumnUse')}>
              {attachment.unused_since
                ? t('auth:attachmentsUnusedSince', { when: when.format(new Date(attachment.unused_since)) })
                : t('auth:attachmentsInUse')}
            </DetailRow>
          </DetailPanel>
          <AttachmentLibraries id={id} holding={attachment.libraries} libraries={libraries ?? []} mayChange={manages} />
        </div>
      </div>
    </AdminPage>
  )
}
