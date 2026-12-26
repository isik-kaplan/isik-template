import type { Metadata } from 'next'

import { OfflineDesk } from '@/components/app-offline/OfflineDesk'

import { sUseTranslation } from '@/i18n'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['auth'])
  return { title: t('auth:offlineHeading') }
}

/** The one page a browser opens without internet. It is stored there signed out, so nothing personal may be rendered
 *  here: what it shows comes from the copy on the device. */
export default async function OfflinePage() {
  const { t } = await sUseTranslation(['auth'])
  return (
    <main className="flex w-full max-w-2xl flex-1 flex-col gap-6 self-center p-6">
      <h1 className="text-3xl font-semibold">{t('auth:offlineHeading')}</h1>
      <OfflineDesk />
    </main>
  )
}
