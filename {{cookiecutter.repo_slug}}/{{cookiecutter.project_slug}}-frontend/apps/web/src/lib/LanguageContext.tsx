'use client'

import { type ReactNode, createContext, useContext } from 'react'

import { languages } from '@/i18n/config'
import type { Language } from '@/i18n/config'

const LanguageContext = createContext<Language>('en')
const OfferedContext = createContext<readonly Language[]>(languages)

export function LanguageProvider({
  language,
  offered = languages,
  children,
}: {
  language: Language
  offered?: readonly Language[]
  children: ReactNode
}) {
  return (
    <LanguageContext.Provider value={language}>
      <OfferedContext.Provider value={offered}>{children}</OfferedContext.Provider>
    </LanguageContext.Provider>
  )
}

export function useLanguage(): Language {
  return useContext(LanguageContext)
}

/** The languages people may pick here: those the server offers of the ones this build ships. */
export function useOfferedLanguages(): readonly Language[] {
  return useContext(OfferedContext)
}
