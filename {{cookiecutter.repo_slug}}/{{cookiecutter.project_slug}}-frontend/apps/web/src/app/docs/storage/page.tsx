import type { Metadata } from 'next'

import { StorageDisclosure } from '@/components/app-legal/StorageDisclosure'

import { sUseTranslation } from '@/i18n'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['legal'])
  return { title: t('legal:storageHeading') }
}

/** What the site stores, on a page of its own beside the legal documents: there even with none switched on, since a
 *  site that sets cookies says so whether or not it publishes a privacy policy. */
export default async function StoragePage() {
  const { t } = await sUseTranslation(['legal'])

  return (
    <>
      <h1 className="sr-only">{t('legal:storageHeading')}</h1>
      <StorageDisclosure />
    </>
  )
}
