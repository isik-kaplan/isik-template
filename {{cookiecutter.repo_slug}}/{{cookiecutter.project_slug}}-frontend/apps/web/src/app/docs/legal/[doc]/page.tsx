import { legalDocumentMetadata, legalDocumentPage } from '@/components/app-legal/legalDocumentPage'

type Props = { params: Promise<{ doc: string }> }

export async function generateMetadata({ params }: Props) {
  return legalDocumentMetadata((await params).doc)
}

/** The version of a legal document in force. */
export default async function DocumentPage({ params }: Props) {
  return legalDocumentPage((await params).doc, null)
}
