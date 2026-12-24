import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { maySeeAttachments } from '@/lib/access'
import { libraryRules } from '@/lib/attachments'
import { serverApi } from '@/lib/serverApi'

/** The attachment libraries declared in code, for staff: their rules, and what each holds now. */
export default async function LibrariesPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeAttachments(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const { data } = await api.attachmentLibraries()
  const libraries = data ?? []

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
            {libraries.map((library) => {
              const rules = libraryRules(library, t, i18n.language)
              return (
                <TableRow key={library.key}>
                  <TableCell>
                    <span className="flex flex-col gap-0.5">
                      <Link
                        href={`/libraries/${encodeURIComponent(library.key)}`}
                        className="font-medium hover:underline"
                      >
                        {library.label}
                      </Link>
                      <span className="font-mono text-2xs text-muted-foreground">{library.key}</span>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <span className="flex flex-col gap-0.5">
                      <span>{rules.types}</span>
                      <span className="text-muted-foreground">{rules.size}</span>
                    </span>
                  </TableCell>
                  <TableCell>{rules.sweep}</TableCell>
                  <TableCell className="font-mono text-2xs">{rules.adds}</TableCell>
                  <TableCell>{rules.holds}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </ListTable>
      </TablePanel>
    </AdminPage>
  )
}
