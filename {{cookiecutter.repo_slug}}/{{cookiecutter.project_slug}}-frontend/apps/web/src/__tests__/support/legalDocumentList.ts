import { type LegalDocument, legalDocumentsAreOn } from '@/lib/legalDocuments'

import documents from './legalDocuments.json'
import { vi } from 'vitest'

/** Both documents a bake can choose, as the backend lists them. */
export const LEGAL_DOCUMENTS = documents as LegalDocument[]

/** Stands in for the backend's answer: every document while they're on, none while off. A test of fewer, none or a
 *  failed answer sets its own. */
export function standIn() {
  const legalDocuments = vi.fn(async (): Promise<readonly LegalDocument[]> =>
    legalDocumentsAreOn() ? LEGAL_DOCUMENTS : []
  )
  const legalDocument = vi.fn(async (slug: string) => (await legalDocuments()).find(({ key }) => key === slug))
  return { legalDocuments, legalDocument }
}
