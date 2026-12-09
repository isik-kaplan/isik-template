import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { NewDraftButton } from '@/components/app-admin/NewDraftButton'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayManageDocuments, maySeeDocuments } from '@/lib/access'
import { legalDocuments, legalTitles } from '@/lib/legalDocuments'
import { serverApi } from '@/lib/serverApi'

/** Every legal document the bake chose and its versions: staff read them, holders of the permission write them. */
export default async function DocumentsPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  const chosen = legalDocuments()
  if (!me || !maySeeDocuments(me) || chosen.length === 0) notFound()
  const mayManage = mayManageDocuments(me)
  const { t } = await sUseTranslation(['auth', 'legal'])
  const titles = legalTitles(t)
  const documents = await Promise.all(
    chosen.map(async ({ slug }) => {
      const [versions, next] = await Promise.all([api.documentVersions(slug), api.nextDocumentLabel(slug)])
      return { slug, versions: versions.data?.results ?? [], nextLabel: next.data?.next_label ?? null }
    })
  )

  return (
    <AdminPage title={t('auth:documentsTitle')} description={t('auth:documentsHint')}>
      {documents.map(({ slug, versions, nextLabel }) => {
        const published = versions.find((version) => version.status === 'published')
        return (
          <TablePanel
            key={slug}
            title={titles[slug]}
            actions={
              mayManage && (
                <NewDraftButton document={slug} fromVersion={published?.label ?? null} nextLabel={nextLabel} />
              )
            }
          >
            <ListTable rows={versions.length} empty={t('auth:documentsNoVersions')}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('auth:adminColumnVersion')}</TableHead>
                  <TableHead>{t('auth:adminColumnStatus')}</TableHead>
                  <TableHead>{t('auth:adminColumnLanguages')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.map((version) => (
                  <TableRow key={version.id}>
                    <TableCell>
                      <Link href={`/documents/${version.id}`} className="font-medium hover:underline">
                        {t('auth:documentsVersionLabel', { label: version.label })}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={version.status === 'draft' ? 'outline' : 'secondary'}>
                          {version.status === 'draft'
                            ? t('auth:documentsDraftBadge')
                            : t('auth:documentsPublishedBadge')}
                        </Badge>
                        {version.requires_reacceptance && (
                          <Badge variant="outline">{t('auth:documentsReacceptanceBadge')}</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {version.texts.map(({ language }) => language).join(', ') || t('auth:documentsNoLanguages')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
          </TablePanel>
        )
      })}
    </AdminPage>
  )
}
