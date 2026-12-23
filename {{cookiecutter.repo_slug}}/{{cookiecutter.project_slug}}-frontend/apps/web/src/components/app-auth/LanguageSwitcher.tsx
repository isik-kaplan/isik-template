'use client'

import { useRouter } from 'next/navigation'

import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/base/select'

import { i18next } from '@/i18n/client'
import type { Language } from '@/i18n/config'
import { useLanguage, useOfferedLanguages } from '@/lib/LanguageContext'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import { anyVersion } from '@isikk/core'
import { useIdempotencyKey } from '@isikk/core/hooks'

// String(), not "?? code": .of() only returns undefined with fallback: "none".
function displayName(code: Language): string {
  return String(new Intl.DisplayNames([code], { type: 'language' }).of(code))
}

export function LanguageSwitcher() {
  const router = useRouter()
  const language = useLanguage()
  const languages = useOfferedLanguages()
  // Not crypto.randomUUID(), which a page served over plain http, as in dev, does not have.
  const switching = useIdempotencyKey()

  async function choose(next: Language) {
    // Picking the current one again still calls this.
    if (next === language) return
    // Any version: this writes the language alone, so there is nothing of anybody else's to overwrite.
    const change = { language: next }
    await createApi(apiOrigin()).updateMe(change, { ...anyVersion(), ...switching.headerFor(change) })
    switching.used()
    // For client components now; server-rendered text follows on refresh().
    await i18next.changeLanguage(next)
    router.refresh()
  }

  // Nothing to switch between with one language.
  if (languages.length < 2) return null

  return (
    <Select value={language} onValueChange={(next) => void choose(next as Language)}>
      <SelectTrigger
        aria-label="Language"
        // Sized as the icon buttons beside it, not as a form field: in a top bar a bordered select reads as the
        // page's own content.
        className="border-0 px-2 text-muted-foreground uppercase hover:text-foreground focus-visible:ring-0"
      >
        {/* The code: two characters of top bar, and the list spells it out the moment it opens. */}
        {language}
      </SelectTrigger>
      <SelectContent>
        {languages.map((code) => (
          <SelectItem key={code} value={code}>
            {displayName(code)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
