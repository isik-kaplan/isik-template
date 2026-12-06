import type { Translate } from '@/i18n/config'
import definition from '@/legal/documents.json'

// Written out rather than built from the slug; its test checks it against documents.json.
export function legalTitles(t: Translate) {
  return {
    'terms-of-service': t('legal:termsOfServiceTitle'),
    'privacy-policy': t('legal:privacyPolicyTitle'),
  }
}

export type LegalSlug = keyof ReturnType<typeof legalTitles>
// path: where it lives on the domain, as the bake was told; proxy.ts serves /legal/<slug> there.
export type LegalDocument = { slug: LegalSlug; path: string; disclosesStorage?: boolean }

/** Every document a visitor agrees to by signing up, in display order, from documents.json; maybe none. */
export const LEGAL_DOCUMENTS = definition.documents as readonly LegalDocument[]

export function isLegalSlug(value: string): value is LegalSlug {
  return LEGAL_DOCUMENTS.some((document) => document.slug === value)
}

const PATHS: Record<string, string> = Object.fromEntries(LEGAL_DOCUMENTS.map(({ slug, path }) => [slug, path]))

/** Where a listed document lives on the domain. */
export function legalHref(slug: LegalSlug): string {
  return PATHS[slug]
}
