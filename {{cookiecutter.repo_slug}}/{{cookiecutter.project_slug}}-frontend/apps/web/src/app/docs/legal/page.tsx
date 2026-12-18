import { notFound, redirect } from 'next/navigation'

import { legalDocuments } from '@/lib/legalDocumentList'
import { legalHref } from '@/lib/legalDocuments'

export default async function LegalIndexPage() {
  const documents = await legalDocuments()
  if (documents.length === 0) notFound()
  redirect(legalHref(documents[0].key))
}
