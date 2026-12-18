import { CONFIG } from '@/config/public'

/** A legal document as the backend declares it, titled in the reader's language. */
export type LegalDocument = { key: string; title: string; discloses_storage: boolean }

/** The backend's LEGAL_DOCUMENTS__ENABLED: read per call, since the config is resolved per request. */
export function legalDocumentsAreOn(): boolean {
  return CONFIG.LEGAL_DOCUMENTS.ENABLED
}

/** Where a legal document lives on the domain. */
export function legalHref(slug: string): string {
  return `/docs/legal/${slug}`
}
