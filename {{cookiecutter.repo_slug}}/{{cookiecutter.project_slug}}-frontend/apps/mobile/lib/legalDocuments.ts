import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { webOrigin } from '@/lib/config'

/** A legal document as the backend declares it, titled in the reader's language. */
export type LegalDocument = { key: string; title: string; discloses_storage: boolean }

/** EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED, the backend's LEGAL_DOCUMENTS__ENABLED; unset, the answer given at
 *  generation. */
export function legalDocumentsAreOn(): boolean {
  return (process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED ?? '{{ "true" if cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" else "false" }}') === 'true'
}

/** The documents signing up agrees to, as the backend declares them, titled in `language`: none while they are
 *  switched off, and none until the backend answers. */
export function useLegalDocuments(language: string): readonly LegalDocument[] {
  const [documents, setDocuments] = useState<readonly LegalDocument[]>([])

  useEffect(() => {
    if (!legalDocumentsAreOn()) return
    // An unreachable backend comes back as a 503 (lib/session's answered), never as a rejection.
    void getApi()
      .legalDocuments(language)
      .then(({ data }) => setDocuments(data ?? []))
  }, [language])

  return documents
}

/** Where a legal document lives on the web app. */
export function legalUrl(slug: string): string {
  return `${webOrigin()}/docs/legal/${slug}`
}
