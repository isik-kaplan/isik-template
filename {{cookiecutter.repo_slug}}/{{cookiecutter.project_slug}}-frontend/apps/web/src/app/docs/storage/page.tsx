import type { Metadata } from 'next'
import Link from 'next/link'

import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

import { sUseTranslation } from '@/i18n'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['legal'])
  return { title: t('legal:storageHeading') }
}

/** What the site stores, on a page of its own: reachable from the footer even with no legal documents switched on,
 *  since a site that sets cookies says so whether or not it publishes a privacy policy. */
export default async function StoragePage() {
  const { t } = await sUseTranslation(['legal'])

  return (
    <main className="flex w-full flex-1 justify-center p-6">
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <h1 className="sr-only">{t('legal:storageHeading')}</h1>
        <StorageDisclosure />
        <Link href="/" className="text-primary self-center text-sm underline underline-offset-4">
          {t('legal:backHome')}
        </Link>
      </div>
    </main>
  )
}
