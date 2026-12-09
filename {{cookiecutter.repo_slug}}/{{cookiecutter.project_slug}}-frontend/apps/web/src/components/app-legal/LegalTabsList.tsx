'use client'

import { usePathname, useRouter } from 'next/navigation'

import { Tabs, TabsList, TabsTrigger } from '@/components/base/tabs'

import { useClientTranslation } from '@/i18n/client'
import { type LegalDocument, type LegalSlug, legalHref, legalTitles } from '@/lib/legalDocuments'

/** The documents come from the server: a 404 under them renders in the browser, before any config is there. */
export function LegalTabsList({ documents }: { documents: readonly LegalDocument[] }) {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  const router = useRouter()
  const titles = legalTitles(t)
  const active =
    documents.find(({ slug }) => pathname === legalHref(slug) || pathname.startsWith(`${legalHref(slug)}/`))?.slug ??
    null

  return (
    <Tabs value={active} onValueChange={(slug: LegalSlug) => router.push(legalHref(slug))}>
      {/* w-full so TabsTrigger's own flex-1 divides the strip evenly, as on the profile card. */}
      <TabsList aria-label={t('legal:documentsNavLabel')} className="w-full">
        {documents.map(({ slug }) => (
          <TabsTrigger key={slug} value={slug}>
            {titles[slug]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
