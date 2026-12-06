import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'
import { Markdown } from '@/components/app/Markdown'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/base/card'

import { sUseTranslation } from '@/i18n'
import { richTextUrls } from '@/lib/attachmentUrls'
import { getLanguage } from '@/lib/getSession'
import { siblingOrigin } from '@/lib/hosts'
import { LEGAL_DOCUMENTS, isLegalSlug, legalTitles } from '@/lib/legalDocuments'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

type Props = { params: Promise<{ doc: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params
  if (!isLegalSlug(doc)) return {}
  const { t } = await sUseTranslation(['legal'])
  return { title: legalTitles(t)[doc] }
}

export default async function LegalDocumentPage({ params }: Props) {
  const { doc } = await params
  if (!isLegalSlug(doc)) notFound()
  const { t } = await sUseTranslation(['legal'])
  const language = await getLanguage()
  // A 404 is a document with nothing published yet, which the page says rather than hides.
  const { data: current } = await (await serverApi()).currentLegalDocument(doc, language)
  const api = siblingOrigin(requestOrigin(await headers()), 'api')
  const disclosesStorage = LEGAL_DOCUMENTS.some(({ slug, disclosesStorage }) => slug === doc && disclosesStorage)

  return (
    <>
      {/* Visually the active tab names the page; a screen reader gets the same name as a heading. */}
      <h1 className="sr-only">{legalTitles(t)[doc]}</h1>
      {current ? (
        <>
          {current.language !== language && (
            <p className="text-muted-foreground text-center text-sm">{t('legal:fallbackNotice')}</p>
          )}
          <p className="text-muted-foreground text-center text-sm">
            {t('legal:versionLine', {
              number: current.number,
              date: new Intl.DateTimeFormat(language, { dateStyle: 'long' }).format(
                new Date(current.effective_at ?? current.published_at)
              ),
            })}
          </p>
          <article lang={current.language}>
            <Markdown urlTransform={richTextUrls(api)}>{current.markdown}</Markdown>
          </article>
          <nav aria-label={t('legal:downloadsLabel')} className="flex justify-center gap-4 text-sm">
            {(['md', 'txt'] as const).map((kind) => (
              <a
                key={kind}
                className="text-primary underline underline-offset-4"
                href={`${api}/v0/legal-documents/${doc}/versions/${current.number}/download/?language=${current.language}&as=${kind}`}
                download
              >
                {t(kind === 'md' ? 'legal:downloadMarkdown' : 'legal:downloadText')}
              </a>
            ))}
          </nav>
        </>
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
