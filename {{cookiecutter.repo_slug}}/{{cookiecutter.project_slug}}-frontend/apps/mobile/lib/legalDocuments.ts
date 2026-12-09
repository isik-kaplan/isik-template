import { webOrigin } from '@/lib/config'

import type { TFunction } from 'i18next'
import definition from 'web/src/legal/documents.json'

// Its test fails when these titles and documents.json name different documents.
export function legalTitles(t: TFunction) {
  return {
    'terms-of-service': t('termsOfServiceTitle'),
    'privacy-policy': t('privacyPolicyTitle'),
  }
}

export type LegalSlug = keyof ReturnType<typeof legalTitles>

// A named function rather than an arrow: a mutant of this runs at import, and one that crashes the module measures
// nothing.
function slugOf(document: { slug: string }): string {
  return document.slug
}

// EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED, the backend's LEGAL_DOCUMENTS__ENABLED; unset, the answer given at generation.
const ENABLED = process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED ?? '{{ "true" if cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" else "false" }}'

/** The documents signing up agrees to, in display order; maybe none, and none while they are switched off. */
export const LEGAL_SLUGS = (ENABLED === 'true' ? definition.documents.map(slugOf) : []) as readonly LegalSlug[]

/** Where a legal document lives on the web app. */
export function legalUrl(slug: LegalSlug): string {
  return `${webOrigin()}/docs/legal/${slug}`
}
