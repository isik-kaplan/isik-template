import type { Metadata } from 'next'
import { headers } from 'next/headers'

import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

{% if cookiecutter.impersonation != "excluded" -%}
import { CONFIG } from '@/config/public'
{% endif -%}
import { sUseTranslation } from '@/i18n'
import { analytics } from '@/lib/analytics'
import { isAdminHost } from '@/lib/hosts'
import { minimumAge } from '@/lib/signupOpen'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['legal'])
  return { title: t('legal:storageHeading') }
}

/** What the site stores, on a page of its own beside the legal documents: there even with none switched on, since a
 *  site that sets cookies says so whether or not it publishes a privacy policy. */
export default async function StoragePage() {
  const { t } = await sUseTranslation(['legal'])
  const disclosed = {
    // The admin's host serves this page too, and nothing is counted there.
    analytics: isAdminHost((await headers()).get('host')) ? null : analytics(),
    // Inlined when the web app is built, as the browser's Sentry reads it.
    sentry: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
    minimumAge: (await minimumAge()) !== null,
{%- if cookiecutter.impersonation != "excluded" %}
    impersonation: CONFIG.IMPERSONATION.ENABLED,
{%- endif %}
  }

  return (
    <>
      <h1 className="sr-only">{t('legal:storageHeading')}</h1>
      <StorageDisclosure disclosed={disclosed} />
    </>
  )
}
