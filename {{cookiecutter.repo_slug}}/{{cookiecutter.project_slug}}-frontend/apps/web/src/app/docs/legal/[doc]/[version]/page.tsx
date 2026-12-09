import { notFound } from 'next/navigation'

import { legalDocumentMetadata, legalDocumentPage } from '@/components/app-legal/legalDocumentPage'

import { isLegalSlug } from '@/lib/legalDocuments'

type Props = { params: Promise<{ doc: string; version: string }> }

/** `latest` for the version in force, `v2` for version 2, `v2.1.0` for 2.1.0; anything else is no page. */
function versionLabel(version: string): string | null | undefined {
  if (version === 'latest') return null
  // As long as a label may be; whether there is such a version is the API's to say.
  const match = /^v(.{1,64})$/.exec(version)
  return match ? match[1] : undefined
}

export async function generateMetadata({ params }: Props) {
  return legalDocumentMetadata((await params).doc)
}

/** A legal document at a version: /latest is the one in force, as the bare address is; /v2 is version 2 for good. */
export default async function DocumentVersionPage({ params }: Props) {
  const { doc, version } = await params
  const label = versionLabel(version)
  if (!isLegalSlug(doc) || label === undefined) notFound()
  return legalDocumentPage(doc, label)
}
