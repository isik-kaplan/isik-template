import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import type React from 'react'

import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'
import { Markdown } from '@/components/app/Markdown'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/base/card'

import { sUseTranslation } from '@/i18n'
import { richTextUrls } from '@/lib/attachmentUrls'
import { getLanguage } from '@/lib/getSession'
import { siblingOrigin } from '@/lib/hosts'
import {
  LEGAL_DOCUMENTS,
  type LegalSlug,
  isLegalSlug,
  legalDocumentsAreOn,
  legalHref,
  legalTitles,
} from '@/lib/legalDocuments'
import { markdownHeadings } from '@/lib/markdownHeadings'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

/** The page's title: the document's name, or nothing for a slug that will be a 404. */
export async function legalDocumentMetadata(doc: string): Promise<Metadata> {
  if (!isLegalSlug(doc)) return {}
  const { t } = await sUseTranslation(['legal'])
  return { title: legalTitles(t)[doc] }
}

/** A legal document's page: the version in force, or with `label` that published version, whether or not it is
 *  in force, so a link to what somebody agreed to keeps working. */
export async function legalDocumentPage(doc: LegalSlug, label: string | null) {
  // Switched off, a document is as gone as one never chosen.
  if (!legalDocumentsAreOn()) notFound()
  const { t } = await sUseTranslation(['legal'])
  const language = await getLanguage()
  const api = await serverApi()
  // A 404 for the version in force is a document with nothing published yet, which the page says rather than hides;
  // for a version asked for by label, it is a page that is not there.
  const [{ data: current }, inForce] = await Promise.all([
    label === null ? api.currentDocument(doc, language) : api.publishedDocumentVersion(doc, label, language),
    label === null ? null : api.currentDocument(doc, language).then(({ data }) => data?.label ?? null),
  ])
  if (label !== null && !current) notFound()
  const apiOrigin = siblingOrigin(requestOrigin(await headers()), 'api')
  const disclosesStorage = LEGAL_DOCUMENTS.some(({ slug, disclosesStorage }) => slug === doc && disclosesStorage)

  const headings = current ? markdownHeadings(current.markdown) : []

  return (
    <>
      {/* Visually the active tab names the page; a screen reader gets the same name as a heading. */}
      <h1 className="sr-only">{legalTitles(t)[doc]}</h1>
      {current ? (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <article lang={current.language} className="flex min-w-0 flex-col gap-4">
            {current.language !== language && <Note>{t('legal:fallbackNotice')}</Note>}
            {label !== null && inForce !== label && (
              <Note>
                {t('legal:pinnedNotice')}{' '}
                <Link href={legalHref(doc)} className="text-foreground underline underline-offset-4">
                  {t('legal:pinnedReadInForce')}
                </Link>
              </Note>
            )}
            <Markdown urlTransform={richTextUrls(apiOrigin)}>{current.markdown}</Markdown>
          </article>
          {/* Beside the text on a wide screen, and kept in view while it scrolls; under it on a narrow one. */}
          <aside className="flex flex-col gap-8 text-sm lg:sticky lg:top-6 lg:self-start">
            <section aria-labelledby="legal-this-version" className="flex flex-col gap-2">
              <h2
                id="legal-this-version"
                className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
              >
                {t('legal:thisVersion')}
              </h2>
              <p>
                {t(label === null ? 'legal:versionLine' : 'legal:pinnedVersionLine', {
                  label: current.label,
                  date: new Intl.DateTimeFormat(language, { dateStyle: 'long' }).format(
                    new Date(current.effective_at ?? current.published_at)
                  ),
                })}
              </p>
              <Link
                href={`${legalHref(doc)}/v${encodeURIComponent(current.label)}`}
                className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {t('legal:permalink')}
              </Link>
              <nav aria-label={t('legal:downloadsLabel')} className="flex gap-4">
                {(['md', 'txt'] as const).map((kind) => (
                  <a
                    key={kind}
                    className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    href={`${apiOrigin}/v0/documents/${doc}/versions/${encodeURIComponent(current.label)}/download/?language=${current.language}&as=${kind}`}
                    download
                  >
                    {t(kind === 'md' ? 'legal:downloadMarkdown' : 'legal:downloadText')}
                  </a>
                ))}
              </nav>
            </section>
            {headings.length > 0 && (
              <nav aria-labelledby="legal-on-this-page" className="flex flex-col gap-2">
                <h2
                  id="legal-on-this-page"
                  className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                >
                  {t('legal:onThisPage')}
                </h2>
                <ol className="flex flex-col gap-1.5 border-l border-border">
                  {headings.map((heading) => (
                    <li key={heading.id} className={heading.level === 3 ? 'pl-6' : 'pl-3'}>
                      <a href={`#${heading.id}`} className="text-muted-foreground hover:text-foreground">
                        {heading.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
          </aside>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('legal:missingTitle')}</CardTitle>
            <CardDescription>{t('legal:missingBody')}</CardDescription>
          </CardHeader>
        </Card>
      )}
      {disclosesStorage && <StorageDisclosure />}
    </>
  )
}

/** A line about the text above it - which language, which version - set apart from the text itself. */
function Note({ children }: { children: React.ReactNode }) {
  return <p className="border-l-2 border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">{children}</p>
}
