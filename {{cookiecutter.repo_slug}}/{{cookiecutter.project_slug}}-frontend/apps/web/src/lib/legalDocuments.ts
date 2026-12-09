import { CONFIG } from '@/config/public'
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
export type LegalDocument = { slug: LegalSlug; disclosesStorage?: boolean }

/** Every document chosen when the project was generated, in display order, from documents.json; maybe none. */
export const LEGAL_DOCUMENTS = definition.documents as readonly LegalDocument[]

/** The backend's LEGAL_DOCUMENTS__ENABLED: read per call, since the config is resolved per request. */
export function legalDocumentsAreOn(): boolean {
  return CONFIG.LEGAL_DOCUMENTS.ENABLED
}

/** The documents a visitor reads and agrees to: none while they are switched off. Every page, link and notice asks
 *  this, not LEGAL_DOCUMENTS. */
export function legalDocuments(): readonly LegalDocument[] {
  return legalDocumentsAreOn() ? LEGAL_DOCUMENTS : []
}

export function isLegalSlug(value: string): value is LegalSlug {
  return LEGAL_DOCUMENTS.some((document) => document.slug === value)
}

/** Where a legal document lives on the domain. */
export function legalHref(slug: LegalSlug): string {
  return `/docs/legal/${slug}`
}
