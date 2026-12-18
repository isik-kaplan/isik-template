import { cache } from 'react'

import { getLanguage } from '@/lib/getSession'
import { type LegalDocument, legalDocumentsAreOn } from '@/lib/legalDocuments'
import { serverApi } from '@/lib/serverApi'

/** The documents a visitor reads and agrees to, as the backend declares them, in their language: none while they
 *  are switched off or the backend can't say. Asked once per request; every page, link and notice asks this. */
export const legalDocuments = cache(async (): Promise<readonly LegalDocument[]> => {
  if (!legalDocumentsAreOn()) return []
  const [api, language] = await Promise.all([serverApi(), getLanguage()])
  const { data } = await api.legalDocuments(language)
  return data ?? []
})

/** The declared document of that slug, or undefined for one never declared, taken out, or switched off. */
export async function legalDocument(slug: string): Promise<LegalDocument | undefined> {
  return (await legalDocuments()).find((document) => document.key === slug)
}
