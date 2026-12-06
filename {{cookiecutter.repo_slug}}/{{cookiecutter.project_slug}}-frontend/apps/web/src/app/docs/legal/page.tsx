import { notFound, redirect } from 'next/navigation'

import { LEGAL_DOCUMENTS, legalHref } from '@/lib/legalDocuments'

export default function LegalIndexPage() {
  if (LEGAL_DOCUMENTS.length === 0) notFound()
  redirect(legalHref(LEGAL_DOCUMENTS[0].slug))
}
