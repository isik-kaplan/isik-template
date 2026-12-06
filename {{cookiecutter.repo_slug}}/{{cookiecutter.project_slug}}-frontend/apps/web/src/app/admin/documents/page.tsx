import Link from 'next/link'
import { notFound } from 'next/navigation'

import { NewDraftButton } from '@/components/app-admin/NewDraftButton'
import { PageShell } from '@/components/app/PageShell'
import { Badge } from '@/components/base/badge'

import { sUseTranslation } from '@/i18n'
import { mayManageDocuments, maySeeDocuments } from '@/lib/access'
import { LEGAL_DOCUMENTS, legalTitles } from '@/lib/legalDocuments'
import { serverApi } from '@/lib/serverApi'

/** Every legal document the bake chose and its versions: staff read them, holders of the permission write them. */
export default async function DocumentsPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeDocuments(me) || LEGAL_DOCUMENTS.length === 0) notFound()
  const mayManage = mayManageDocuments(me)
  const { t } = await sUseTranslation(['auth', 'legal'])
  const titles = legalTitles(t)
  const documents = await Promise.all(
    LEGAL_DOCUMENTS.map(async ({ slug }) => ({
      slug,
      versions: (await api.legalDocumentVersions(slug)).data?.results ?? [],
    }))
  )

  return (
    <PageShell title={t('auth:documentsTitle')} description={t('auth:documentsHint')}>
      <div className="flex flex-col gap-8">
        {documents.map(({ slug, versions }) => {
          const published = versions.find((version) => version.status === 'published')
          return (
            <section key={slug} aria-labelledby={`document-${slug}`} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id={`document-${slug}`} className="text-lg font-semibold">
                  {titles[slug]}
                </h2>
                {mayManage && <NewDraftButton document={slug} fromVersion={published?.number ?? null} />}
              </div>
              {versions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('auth:documentsNoVersions')}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {versions.map((version) => (
                    <li key={version.id} className="flex flex-wrap items-center gap-3 py-3">
                      <Link
                        href={`/documents/${version.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {t('auth:documentsVersionLabel', { number: version.number })}
                      </Link>
                      <Badge variant={version.status === 'draft' ? 'outline' : 'secondary'}>
                        {version.status === 'draft' ? t('auth:documentsDraftBadge') : t('auth:documentsPublishedBadge')}
                      </Badge>
                      <span className="text-sm text-muted-foreground">
                        {version.texts.length
                          ? t('auth:documentsLanguages', {
                              languages: version.texts.map(({ language }) => language).join(', '),
                            })
                          : t('auth:documentsNoLanguages')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </PageShell>
  )
}
