'use client'

import Link from 'next/link'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { type LegalDocument, type LegalSlug, legalHref, legalTitles } from '@/lib/legalDocuments'

// A placeholder for the list, so the links go where the translation puts it.
const LIST = '\u0000'

/** "By continuing, you agree to ..." with a link to every document, wherever an account is created. The documents
 *  come from the server, which reads whether they are on. */
export function LegalConsentNotice({ documents }: { documents: readonly LegalDocument[] }) {
  const { t } = useClientTranslation(['legal'])
  const language = useLanguage()
  if (documents.length === 0) return null
  const titles = legalTitles(t)
  const [before, after] = t('legal:consentNotice', { documents: LIST }).split(LIST)
  // A conjunction ("A, B and C") is ListFormat's default.
  const parts = new Intl.ListFormat(language).formatToParts(documents.map(({ slug }) => slug))

  return (
    <p className="text-muted-foreground text-center text-xs">
      {before}
      {parts.map((part, index) =>
        part.type === 'element' ? (
          // A new tab, so reading the terms does not throw away a half-filled signup form.
          <Link
            key={index}
            href={legalHref(part.value as LegalSlug)}
            target="_blank"
            className="text-primary underline underline-offset-4"
          >
            {titles[part.value as LegalSlug]}
            <span className="sr-only"> {t('legal:opensInNewTab')}</span>
          </Link>
        ) : (
          part.value
        )
      )}
      {after}
    </p>
  )
}
