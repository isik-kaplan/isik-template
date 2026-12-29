import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import type React from 'react'

import { LegalBar } from '@/components/app-legal/LegalBar'
import { LegalPaper } from '@/components/app-legal/LegalPaper'
import { Markdown } from '@/components/app/Markdown'
import { When } from '@/components/app/When'

import { sUseTranslation } from '@/i18n'
import { richTextUrls } from '@/lib/attachmentUrls'
import { getLanguage } from '@/lib/getSession'
import { siblingOrigin } from '@/lib/hosts'
import { legalDocument, legalDocuments } from '@/lib/legalDocumentList'
import { legalHref } from '@/lib/legalDocuments'
import { markdownHeadings } from '@/lib/markdownHeadings'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'
import { HERE } from '@/lib/when'

// A link to a heading leaves it below the bar, which takes two lines on a phone.
const UNDER_THE_BAR = '[&_:is(h2,h3)]:scroll-mt-28 sm:[&_:is(h2,h3)]:scroll-mt-20'

/** The page's title: the document's name, or nothing for a slug that will be a 404. */
export async function legalDocumentMetadata(doc: string): Promise<Metadata> {
  const document = await legalDocument(doc)
  return document ? { title: document.title } : {}
}

/** A legal document's page: the version in force, or with `label` that published version, whether or not it is
 *  in force, so a link to what somebody agreed to keeps working. */
export async function legalDocumentPage(doc: string, label: string | null) {
  // Switched off, a document is as gone as one never declared.
  const document = await legalDocument(doc)
  if (!document) notFound()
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

  // The page names the document already, so a text that opens with the same words doesn't say it twice.
  const text = current?.markdown.replace(/^# (.+)\n/, (line, first) => (first === document.title ? '' : line))

  return (
    <LegalPaper
      bar={<LegalBar documents={await legalDocuments()} headings={text ? markdownHeadings(text) : []} />}
      title={document.title}
      subtitle={
        current && (
          <When
            at={current.effective_at ?? current.published_at}
            as="day"
            said={t(label === null ? 'legal:versionLine' : 'legal:pinnedVersionLine', {
              label: current.label,
              date: HERE,
            })}
          />
        )
      }
    >
      {current ? (
        <article lang={current.language} className={`flex max-w-[46rem] min-w-0 flex-col gap-4 ${UNDER_THE_BAR}`}>
          {current.language !== language && <Note>{t('legal:fallbackNotice')}</Note>}
          {inForce !== label && (
            <Note>
              {t('legal:pinnedNotice')}{' '}
              <Link href={legalHref(doc)} className="text-foreground underline underline-offset-4">
                {t('legal:pinnedReadInForce')}
              </Link>
            </Note>
          )}
          <Markdown urlTransform={richTextUrls(apiOrigin)}>{text!}</Markdown>
        </article>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">{t('legal:missingTitle')}</p>
          <p className="text-muted-foreground">{t('legal:missingBody')}</p>
        </div>
      )}
    </LegalPaper>
  )
}

/** A line about the text above it - which language, which version - set apart from the text itself. */
function Note({ children }: { children: React.ReactNode }) {
  return <p className="border-l-2 border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">{children}</p>
}
