import { notFound } from 'next/navigation'

import { legalDocumentMetadata, legalDocumentPage } from '@/components/app-legal/legalDocumentPage'

import { isLegalSlug } from '@/lib/legalDocuments'

type Props = { params: Promise<{ doc: string }> }

export async function generateMetadata({ params }: Props) {
  return legalDocumentMetadata((await params).doc)
}

/** The version of a legal document in force. */
export default async function DocumentPage({ params }: Props) {
  const { doc } = await params
  if (!isLegalSlug(doc)) notFound()
  return legalDocumentPage(doc, null)
}
