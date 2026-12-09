import { notFound, redirect } from 'next/navigation'

import { legalDocuments, legalHref } from '@/lib/legalDocuments'

export default function LegalIndexPage() {
  const documents = legalDocuments()
  if (documents.length === 0) notFound()
  redirect(legalHref(documents[0].slug))
}
