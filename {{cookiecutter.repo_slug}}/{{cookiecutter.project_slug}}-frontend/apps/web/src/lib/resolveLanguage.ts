import { languages } from '@/i18n/config'
import type { Language } from '@/i18n/config'

// The saved preference, then Accept-Language (exact or base subtag), then the default: each only if offered.
export function resolveLanguage(
  userLanguage: string | null | undefined,
  acceptLanguageHeader: string | null,
  offered: readonly Language[] = languages
): Language {
  const isOffered = (code: string): code is Language => (offered as readonly string[]).includes(code)
  if (userLanguage && isOffered(userLanguage)) {
    return userLanguage
  }

  // An empty entry ("en,,fr") falls through like any unsupported tag.
  const requested = (acceptLanguageHeader ?? '').split(',').map((entry) => entry.split(';')[0].trim().toLowerCase())

  for (const tag of requested) {
    if (isOffered(tag)) return tag
    const base = tag.split('-')[0]
    if (base && isOffered(base)) return base
  }

  return 'en'
}
