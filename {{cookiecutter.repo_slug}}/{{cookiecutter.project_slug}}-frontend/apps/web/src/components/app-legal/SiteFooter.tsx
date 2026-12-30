'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { useClientTranslation } from '@/i18n/client'
import { openCookieCard } from '@/lib/cookieCard'
{%- if cookiecutter.legal_documents != "excluded" %}
import { type LegalDocument, legalHref } from '@/lib/legalDocuments'
{%- endif %}
import { inTheShell } from '@/lib/shellSurface'
import { STORAGE_PAGE } from '@/lib/storageDisclosure'

/** A disclosure in one line; `asksConsent` where analytics stores something, which CookieCard asks about. Both props
 *  come from the server, which reads what is on: a 404 renders this in the browser, before any config is there. */
export function SiteFooter({% if cookiecutter.legal_documents != "excluded" %}{
  documents,
  asksConsent = false,
}: {
  documents: readonly LegalDocument[]
  asksConsent?: boolean
}{% else %}{ asksConsent = false }: { asksConsent?: boolean }{% endif %}) {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  // The shell fills the window: a footer under it would only scroll the shell away.
  if (inTheShell(pathname)) return null

  return (
    <footer className="text-muted-foreground flex flex-col items-center gap-2 border-t border-border px-6 py-4 text-center text-xs">
{%- if cookiecutter.legal_documents != "excluded" %}
      {documents.length > 0 && (
        <nav aria-label={t('legal:footerNavLabel')}>
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            {documents.map(({ key, title }) => (
              <li key={key}>
                <Link href={legalHref(key)} className="underline-offset-4 hover:text-foreground hover:underline">
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
{%- endif %}
      <p>
        {asksConsent ? t('legal:footerStorageNoticeAnalytics') : t('legal:footerStorageNotice')}{' '}
        <Link href={STORAGE_PAGE} className="underline-offset-4 hover:text-foreground hover:underline">
          {t('legal:footerStorageLink')}
        </Link>
        {/* The page has the same choices itself. */}
        {pathname !== STORAGE_PAGE && (
          <>
            {' · '}
            <button
              type="button"
              onClick={openCookieCard}
              className="cursor-pointer underline-offset-4 hover:text-foreground hover:underline"
            >
              {t('legal:footerCookieChoices')}
            </button>
          </>
        )}
      </p>
    </footer>
  )
}
