import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { NewDraftButton } from '@/components/app-admin/NewDraftButton'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { fieldsFor } from '@/components/app-admin/pages/fields'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'

import { mayManageDocuments } from '@/lib/access'
import { languageName } from '@/lib/languageName'
import { legalDocuments } from '@/lib/legalDocumentList'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { documentVersions } from './resource'

/** Every declared legal document and its versions: staff read them, holders of the permission write them. */
export default async function DocumentsPage() {
  const { api, me, t, language } = await visit(documentVersions.see)
  const chosen = await legalDocuments()
  if (chosen.length === 0) notFound()
  const documents = await Promise.all(
    chosen.map(async ({ key: slug, title }) => {
      const [versions, next] = await Promise.all([api.documentVersions(slug), api.nextDocumentLabel(slug)])
      return { slug, title, versions: versions.data?.results ?? [], nextLabel: next.data?.next_label ?? null }
    })
  )
  const show = fieldsFor<ApiType<'DocumentVersion'>>(language, ({ id }) => `/documents/${id}`)

  return (
    <AdminPage title={t('auth:documentsTitle')} description={t('auth:documentsHint')}>
      {documents.map(({ slug, title, versions, nextLabel }) => {
        const published = versions.find((version) => version.status === 'published')
        return (
          <TablePanel
            key={slug}
            title={title}
            actions={
              mayManageDocuments(me) && (
                <NewDraftButton document={slug} fromVersion={published?.label ?? null} nextLabel={nextLabel} />
              )
            }
          >
            <RowTable
              rows={versions}
              keyOf={(version) => version.id}
              empty={t('auth:documentsNoVersions')}
              fields={[
                show.own(({ label }) => t('auth:documentsVersionLabel', { label }), t('auth:adminColumnVersion')),
                {
                  label: t('auth:adminColumnStatus'),
                  cell: (version) => (
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={version.status === 'draft' ? 'outline' : 'secondary'}>
                        {version.status === 'draft' ? t('auth:documentsDraftBadge') : t('auth:documentsPublishedBadge')}
                      </Badge>
                      {version.requires_reacceptance && (
                        <Badge variant="outline">{t('auth:documentsReacceptanceBadge')}</Badge>
                      )}
                    </div>
                  ),
                },
                show.text(
                  ({ texts }) =>
                    texts.map((text) => languageName(text.language)).join(', ') || t('auth:documentsNoLanguages'),
                  t('auth:adminColumnLanguages')
                ),
              ]}
              t={t}
            />
          </TablePanel>
        )
      })}
    </AdminPage>
  )
}
