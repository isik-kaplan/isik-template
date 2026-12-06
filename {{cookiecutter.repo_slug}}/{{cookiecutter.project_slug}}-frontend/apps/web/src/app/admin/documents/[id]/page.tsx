import { notFound } from 'next/navigation'

import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
import { PageShell } from '@/components/app/PageShell'

import { sUseTranslation } from '@/i18n'
import { languages } from '@/i18n/config'
import { mayManageDocuments, maySeeDocuments } from '@/lib/access'
import { isLegalSlug, legalTitles } from '@/lib/legalDocuments'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One version of a legal document: its text per language, and, while a draft, saving, publishing or deleting it. */
export default async function DocumentVersionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeDocuments(me)) notFound()
  const response = await api.legalDocumentVersion(id)
  const version = response.data
  if (!version || !isLegalSlug(version.document)) notFound()
  // Each with its own ETag, so a save is refused when somebody else saved since.
  const texts = await Promise.all(
    version.texts.map(async ({ id: textId }) => {
      const read = await api.legalDocumentText(textId)
      return { text: read.data!, etag: etagOf(read.response) }
    })
  )
  const { t } = await sUseTranslation(['auth', 'legal'])

  return (
    <PageShell
      title={`${legalTitles(t)[version.document]} · ${t('auth:documentsVersionLabel', { number: version.number })}`}
      backHref="/documents"
      backLabel={t('auth:documentsBack')}
    >
      {/* Keyed on every version shown, so a refresh after a save opens on what was saved. */}
      <LegalVersionEditor
        key={[etagOf(response.response), ...texts.map(({ etag }) => etag)].join()}
        version={version}
        etag={etagOf(response.response)}
        texts={texts}
        languages={[...languages]}
        mayManage={mayManageDocuments(me) && version.status === 'draft'}
      />
    </PageShell>
  )
}
