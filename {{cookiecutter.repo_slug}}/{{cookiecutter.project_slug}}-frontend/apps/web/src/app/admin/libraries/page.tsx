import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeAttachments } from '@/lib/access'
import { fileSize } from '@/lib/attachments'
import { serverApi } from '@/lib/serverApi'

/** The attachment libraries declared in code, for staff: their rules, and what each holds now. Read only. */
export default async function LibrariesPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeAttachments(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const { data } = await api.attachmentLibraries()
  const libraries = data ?? []
  const days = new Intl.NumberFormat(i18n.language, { style: 'unit', unit: 'day', unitDisplay: 'long' })

  return (
    <AdminPage title={t('auth:librariesTitle')} description={t('auth:librariesHint')}>
      <TablePanel title={t('auth:librariesTitle')}>
        <ListTable rows={libraries.length} empty={t('auth:librariesEmpty')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:librariesColumnLibrary')}</TableHead>
              <TableHead>{t('auth:librariesColumnTakes')}</TableHead>
              <TableHead>{t('auth:librariesColumnSweep')}</TableHead>
              <TableHead>{t('auth:librariesColumnAdds')}</TableHead>
              <TableHead>{t('auth:librariesColumnHolds')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {libraries.map((library) => (
              <TableRow key={library.key}>
                <TableCell>
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{library.label}</span>
                    <span className="font-mono text-2xs text-muted-foreground">{library.key}</span>
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <span className="flex flex-col gap-0.5">
                    <span>{library.content_types?.join(', ') ?? t('auth:librariesAnyType')}</span>
                    <span className="text-muted-foreground">
                      {library.max_size === null
                        ? t('auth:librariesAnySize')
                        : t('auth:librariesUpTo', { size: fileSize(library.max_size, i18n.language) })}
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  {library.sweep_after === null
                    ? t('auth:librariesKept')
                    : t('auth:librariesSweptAfter', { after: days.format(Math.round(library.sweep_after / 86400)) })}
                </TableCell>
                <TableCell className="font-mono text-2xs">
                  {library.add_permission ?? t('auth:librariesAnybody')}
                </TableCell>
                <TableCell>
                  {/* Its files, newest first: the attachments list narrowed to it. */}
                  <Link
                    href={`/attachments?library=${encodeURIComponent(library.key)}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {t('auth:librariesHolds', { count: library.files, size: fileSize(library.size, i18n.language) })}
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
    </AdminPage>
  )
}
