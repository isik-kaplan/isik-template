import Link from 'next/link'

import type React from 'react'

import { sUseTranslation } from '@/i18n'

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const { t } = await sUseTranslation(['legal'])

  return (
    <main className="flex w-full flex-1 justify-center bg-canvas p-3 sm:p-6 sm:pt-12">
      <div className="flex w-full max-w-4xl flex-col gap-6">
        {children}
        <Link href="/" className="text-primary self-center text-sm underline underline-offset-4">
          {t('legal:backHome')}
        </Link>
      </div>
    </main>
  )
}
