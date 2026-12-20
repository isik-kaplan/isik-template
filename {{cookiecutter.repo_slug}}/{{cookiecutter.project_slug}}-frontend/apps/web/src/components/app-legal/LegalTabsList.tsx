'use client'

import { usePathname, useRouter } from 'next/navigation'

import { Tabs, TabsList, TabsTrigger } from '@/components/base/tabs'

import { useClientTranslation } from '@/i18n/client'
import { type LegalDocument, legalHref } from '@/lib/legalDocuments'
import { STORAGE_PAGE } from '@/lib/storageDisclosure'

/** Each document's tab, then the storage list's. The documents come from the server: a 404 under them renders in the
 *  browser, before any config is there. */
export function LegalTabsList({ documents }: { documents: readonly LegalDocument[] }) {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  const router = useRouter()
  // Each tab's value is the page it opens, so a document's slug can't collide with the storage tab.
  const tabs = [
    ...documents.map(({ key, title }) => ({ href: legalHref(key), title })),
    { href: STORAGE_PAGE, title: t('legal:storageHeading') },
  ]
  const active = tabs.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.href ?? null

  return (
    <Tabs value={active} onValueChange={(href: string) => router.push(href)}>
      {/* w-full so TabsTrigger's own flex-1 divides the strip evenly, as on the profile card. */}
      <TabsList aria-label={t('legal:documentsNavLabel')} className="w-full">
        {tabs.map(({ href, title }) => (
          <TabsTrigger key={href} value={href}>
            {title}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
