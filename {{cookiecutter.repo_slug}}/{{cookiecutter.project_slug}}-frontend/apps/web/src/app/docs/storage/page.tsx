import type { Metadata } from 'next'
import { headers } from 'next/headers'

{% if cookiecutter.legal_documents != "excluded" -%}
import { LegalBar } from '@/components/app-legal/LegalBar'
{% endif -%}
import { LegalPaper } from '@/components/app-legal/LegalPaper'
import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

{% if cookiecutter.impersonation != "excluded" -%}
import { CONFIG } from '@/config/public'
{% endif -%}
import { sUseTranslation } from '@/i18n'
import { analytics } from '@/lib/analytics'
{%- if cookiecutter.offline != "excluded" %}
import { getSession } from '@/lib/getSession'
{%- endif %}
import { isAdminHost } from '@/lib/hosts'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}
import { minimumAge } from '@/lib/signupOpen'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['legal'])
  return { title: t('legal:storageHeading') }
}

/** What the site stores, on a page of its own beside the legal documents: there even with none switched on, since a
 *  site that sets cookies says so whether or not it publishes a privacy policy. */
export default async function StoragePage() {
  const { t } = await sUseTranslation(['legal'])
{%- if cookiecutter.legal_documents != "excluded" %}
  const documents = await legalDocuments()
{%- endif %}
  const disclosed = {
    // The admin's host serves this page too, and nothing is counted there.
    analytics: isAdminHost((await headers()).get('host')) ? null : analytics(),
    // Inlined when the web app is built, as the browser's Sentry reads it.
    sentry: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
    minimumAge: (await minimumAge()) !== null,
{%- if cookiecutter.offline != "excluded" %}
    // Whether it is on is said to whoever is signed in: only their browser ever holds a copy.
    offline: Boolean((await getSession())?.user.offline_days),
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    impersonation: CONFIG.IMPERSONATION.ENABLED,
{%- endif %}
  }

  return (
{%- if cookiecutter.legal_documents != "excluded" %}
    <LegalPaper
      // With no documents, this is the only page: a bar with one link says nothing.
      bar={documents.length > 0 && <LegalBar documents={documents} headings={[]} />}
      title={t('legal:storageHeading')}
    >
{%- else %}
    <LegalPaper title={t('legal:storageHeading')}>
{%- endif %}
      <StorageDisclosure disclosed={disclosed} />
    </LegalPaper>
  )
}
