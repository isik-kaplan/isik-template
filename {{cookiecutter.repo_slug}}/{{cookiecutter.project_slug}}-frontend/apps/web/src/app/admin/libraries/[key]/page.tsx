import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { AttachmentLink } from '@/components/app-admin/AttachmentLink'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import type { Asked } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeAttachments } from '@/lib/access'
import { attachmentFilters, fileSize, libraryRules } from '@/lib/attachments'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

/** One declared library, for staff: its rules, and the files in it a page at a time. */
export default async function LibraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>
  searchParams: Promise<Asked>
}) {
  const key = decodeURIComponent((await params).key)
  const api = await serverApi()
  const [{ data: me }, { data: declared }] = await Promise.all([api.me(), api.attachmentLibraries()])
  const library = declared?.find((each) => each.key === key)
  if (!me || !library || !maySeeAttachments(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const specs = attachmentFilters(t)
  const { data } = await api.attachments({ ...pagedQueryFrom(specs, asked), library: key })
  const attachments = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const files = siblingOrigin(requestOrigin(await headers()), 'api')
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const rules = libraryRules(library, t, i18n.language)
  const back = { href: '/libraries', label: t('auth:librariesBack') }

  return (
    <AdminPage title={library.label} back={back}>
      <DetailPanel>
        <DetailRow label={t('auth:libraryKey')}>
          <span className="font-mono text-2xs">{library.key}</span>
        </DetailRow>
        <DetailRow label={t('auth:librariesColumnTakes')}>{rules.types}</DetailRow>
        <DetailRow label={t('auth:libraryLargestFile')}>{rules.size}</DetailRow>
        <DetailRow label={t('auth:librariesColumnSweep')}>{rules.sweep}</DetailRow>
        <DetailRow label={t('auth:librariesColumnAdds')}>
          <span className="font-mono text-2xs">{rules.adds}</span>
        </DetailRow>
        <DetailRow label={t('auth:librariesColumnHolds')}>{rules.holds}</DetailRow>
      </DetailPanel>
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:libraryFilesTitle')}>
        <ListTable
          rows={attachments.length}
          empty={emptyLine(specs, asked, t('auth:attachmentsEmpty'), t('auth:attachmentsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:attachmentsColumnFile')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnType')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnSize')}</TableHead>
              <TableHead>{t('auth:attachmentsColumnUse')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {attachments.map((attachment) => (
              <TableRow key={attachment.id}>
                <TableCell>
                  <AttachmentLink attachment={attachment} files={files} />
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
