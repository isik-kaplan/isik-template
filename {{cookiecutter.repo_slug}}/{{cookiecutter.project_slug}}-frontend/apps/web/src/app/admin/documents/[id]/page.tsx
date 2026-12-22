import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { ExternalLink } from 'lucide-react'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
import { Badge } from '@/components/base/badge'
import { buttonVariants } from '@/components/base/button'

import { sUseTranslation } from '@/i18n'
import { languages } from '@/i18n/config'
import { mayManageDocuments, maySeeDocuments } from '@/lib/access'
import { siblingOrigin } from '@/lib/hosts'
import { legalDocument } from '@/lib/legalDocumentList'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One version of a legal document: its text per language, and, while a draft, saving, publishing or deleting it. */
export default async function DocumentVersionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeDocuments(me)) notFound()
  const response = await api.documentVersion(id)
  const version = response.data
  // One no longer declared, or switched off, has no page here either.
  const document = version && (await legalDocument(version.document))
  if (!version || !document) notFound()
  // Each with its own ETag, so a save is refused when somebody else saved since.
  const reads = await Promise.all(version.texts.map(({ id: textId }) => api.documentText(textId)))
  // A text that could not be read would open as empty, and saving it would make a second one: no page instead.
  if (reads.some((read) => !read.data)) notFound()
  const texts = reads.map((read) => ({ text: read.data!, etag: etagOf(read.response) }))
  const { t } = await sUseTranslation(['auth'])

  const back = { href: '/documents', label: t('auth:documentsBack') }
  // This version's own address on the site, which keeps showing it after a later one comes into force.
  const published = `${siblingOrigin(requestOrigin(await headers()), null)}/docs/legal/${version.document}/v${version.label}`
  return (
    <AdminPage
      title={`${document.title} · ${t('auth:documentsVersionLabel', { label: version.label })}`}
      back={back}
      actions={
        version.status === 'published' && (
          <a
            href={published}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ExternalLink aria-hidden="true" />
            {t('auth:documentsOpenPublished')}
          </a>
        )
      }
      badge={
        <Badge variant={version.status === 'draft' ? 'outline' : 'secondary'}>
          {version.status === 'draft' ? t('auth:documentsDraftBadge') : t('auth:documentsPublishedBadge')}
        </Badge>
      }
    >
      {/* Keyed on every version shown, so a refresh after a save opens on what was saved. */}
      <LegalVersionEditor
        // The version alone: a save of their own must not remount it over what they typed since.
        key={version.id}
        version={version}
        etag={etagOf(response.response)}
        texts={texts}
        languages={[...languages]}
        mayManage={mayManageDocuments(me) && version.status === 'draft'}
      />
    </AdminPage>
  )
}
