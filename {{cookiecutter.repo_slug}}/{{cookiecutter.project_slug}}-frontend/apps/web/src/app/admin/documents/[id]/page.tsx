import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { ExternalLink } from 'lucide-react'

import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { RowLink } from '@/components/app-admin/pages/fields'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { buttonVariants } from '@/components/base/button'

import { languages } from '@/i18n/config'
import { mayManageDocuments } from '@/lib/access'
import { siblingOrigin } from '@/lib/hosts'
import { languageName } from '@/lib/languageName'
import { legalDocument } from '@/lib/legalDocumentList'
import { requestOrigin } from '@/lib/requestOrigin'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

import { documentVersions } from '../resource'

/** One version of a legal document: its text per language, which texts name the document, and, while a draft, saving,
 *  publishing or deleting it. */
export default detailPage(documentVersions, {
  load: async ({ api, id, row: version }) => {
    const document = await legalDocument(version.document)
    // One no longer declared, or switched off, has no page here either.
    if (!document) notFound()
    // Each with its own ETag, so a save is refused when somebody else saved since.
    const [reads, { data: naming }] = await Promise.all([
      Promise.all(version.texts.map(({ id: textId }) => api.documentText(textId))),
      api.documentNamedIn(id),
    ])
    // A text that could not be read would open as empty, and saving it would make a second one: no page instead.
    if (reads.some((read) => !read.data)) notFound()
    return {
      title: document.title,
      texts: reads.map((read) => ({ text: read.data!, etag: etagOf(read.response) })),
      // A list that answered nothing lists nothing, rather than failing the page.
      namedIn: naming ?? [],
      site: siblingOrigin(requestOrigin(await headers()), null),
    }
  },
  title: ({ t, row, more }) => `${more.title} · ${t('auth:documentsVersionLabel', { label: row.label })}`,
  actions: ({ t, row: version, more: { site } }) =>
    version.status === 'published' && (
      <a
        // This version's own address on the site, which keeps showing it after a later one comes into force.
        href={`${site}/docs/legal/${version.document}/v${version.label}`}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        <ExternalLink aria-hidden="true" />
        {t('auth:documentsOpenPublished')}
      </a>
    ),
  badge: ({ t, row: { status } }) => (
    <Badge variant={status === 'draft' ? 'outline' : 'secondary'}>
      {status === 'draft' ? t('auth:documentsDraftBadge') : t('auth:documentsPublishedBadge')}
    </Badge>
  ),
  children: ({ me, t, row: version, etag, more }) => (
    <>
      <LegalVersionEditor
        // The version alone: a save of their own must not remount it over what they typed since.
        key={version.id}
{%- if cookiecutter.offline != "excluded" %}
        title={more.title}
{%- endif %}
        version={version}
        etag={etag}
        texts={more.texts}
        languages={[...languages]}
        mayManage={mayManageDocuments(me) && version.status === 'draft'}
      />
      <TablePanel title={t('auth:documentsNamedIn')}>
        <RowTable
          rows={more.namedIn}
          keyOf={(text) => `${text.version}:${text.language}`}
          empty={t('auth:documentsNamedInEmpty')}
          fields={[
            {
              label: t('auth:documentsNamedInColumnDocument'),
              cell: (text) => (
                <RowLink strong href={`/documents/${text.version}`}>
                  {`${text.title} · ${t('auth:documentsVersionLabel', { label: text.label })}`}
                </RowLink>
              ),
            },
            { label: t('auth:documentsNamedInColumnLanguage'), cell: (text) => languageName(text.language) },
            {
              label: t('auth:adminColumnStatus'),
              cell: (text) =>
                text.status === 'draft' ? t('auth:documentsDraftBadge') : t('auth:documentsPublishedBadge'),
            },
          ]}
          t={t}
        />
      </TablePanel>
    </>
  ),
})
