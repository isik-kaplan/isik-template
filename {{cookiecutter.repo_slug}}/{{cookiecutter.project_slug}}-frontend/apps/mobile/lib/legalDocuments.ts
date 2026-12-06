import { webOrigin } from '@/lib/config'

import type { TFunction } from 'i18next'
import definition from 'web/src/legal/documents.json'

// Its test fails when these titles and documents.json name different documents.
export function legalTitles(t: TFunction) {
  return {
    'terms-of-service': t('termsOfServiceTitle'),
    'privacy-policy': t('privacyPolicyTitle'),
  }
}

export type LegalSlug = keyof ReturnType<typeof legalTitles>

const DOCUMENTS = definition.documents as readonly { slug: LegalSlug; path: string }[]

/** The documents signing up agrees to, in display order; maybe none. */
export const LEGAL_SLUGS = DOCUMENTS.map(({ slug }) => slug)

const PATHS: Record<string, string> = Object.fromEntries(DOCUMENTS.map(({ slug, path }) => [slug, path]))

/** Where a listed document lives on the web app. */
export function legalUrl(slug: LegalSlug): string {
  return `${webOrigin()}${PATHS[slug]}`
}
