import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { UploadAttachmentButton } from '@/components/app-admin/UploadAttachmentButton'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayManageAttachments, maySeeAttachments } from '@/lib/access'
import { attachmentUrl } from '@/lib/attachmentUrls'
import { fileSize, isImage } from '@/lib/attachments'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type AttachmentsQuery = NonNullable<ApiQuery<'/v0/attachments/'>>

/** Every attached file, for staff: in which libraries, how large, whether anything shows it; holders of the
 *  attachments permission upload more. */
export default async function AttachmentsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeAttachments(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const { data: libraries } = await api.attachmentLibraries()
  const declared = libraries ?? []
  const specs = [
    filtersFor<AttachmentsQuery>().on({
      name: 'library',
      label: t('auth:attachmentsLibraryFilter'),
      anyLabel: t('auth:attachmentsFilterAny'),
      options: declared.map((library) => ({ value: library.key, label: library.label })),
    }),
    filtersFor<AttachmentsQuery>().on({
      name: 'content_type',
      label: t('auth:attachmentsTypeFilter'),
      anyLabel: t('auth:attachmentsFilterAny'),
      options: [{ value: 'image/*', label: t('auth:attachmentsTypeImages') }],
    }),
    filtersFor<AttachmentsQuery>().boolean({
      name: 'unused',
      label: t('auth:attachmentsUseFilter'),
      anyLabel: t('auth:attachmentsFilterAny'),
      yes: t('auth:attachmentsUnused'),
      no: t('auth:attachmentsInUse'),
    }),
  ]
  const asked = await searchParams
  const { data } = await api.attachments(pagedQueryFrom(specs, asked))
  const attachments = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const files = siblingOrigin(requestOrigin(await headers()), 'api')
  const labelOf = (key: string) => declared.find((library) => library.key === key)?.label ?? key
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

  return (
    <AdminPage
      title={t('auth:attachmentsTitle')}
      description={t('auth:attachmentsHint')}
      actions={mayManageAttachments(me) && <UploadAttachmentButton libraries={declared} />}
    >
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:attachmentsTitle')}>
        <ListTable
          rows={attachments.length}
          empty={emptyLine(specs, asked, t('auth:attachmentsEmpty'), t('auth:attachmentsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:attachmentsColumnFile')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnLibraries')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnType')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnSize')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnUse')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {attachments.map((attachment) => (
              <TableRow key={attachment.id}>
                <TableCell>
                  <Link href={`/attachments/${attachment.id}`} className="flex items-center gap-3 hover:underline">
                    {isImage(attachment.content_type) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- served by the API, sized here.
                      <img
                        src={attachmentUrl(files, attachment.id)}
                        alt=""
                        className="size-9 shrink-0 border border-border object-cover"
                      />
                    ) : (
                      <span className="size-9 shrink-0 border border-border bg-muted" aria-hidden="true" />
                    )}
                    <span className="font-medium">{attachment.name}</span>
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">
                    {attachment.libraries.map((key) => (
                      <Badge key={key} variant="outline">
                        {labelOf(key)}
                      </Badge>
                    ))}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{attachment.content_type}</TableCell>
                <TableCell>{fileSize(attachment.size, i18n.language)}</TableCell>
                <TableCell>
                  {attachment.unused_since
                    ? t('auth:attachmentsUnusedSince', { when: when.format(new Date(attachment.unused_since)) })
                    : t('auth:attachmentsInUse')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
