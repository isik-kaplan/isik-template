'use client'

import { type ReactNode, createContext, useContext } from 'react'

// language: the saved preference, absent when unset. The language in effect is useLanguage()'s.
// age_due: the day their account waits for a birth date from, or "now"; absent while nothing is owed.
// email_refused: whether mail to their address comes back, so notices skip it.
{%- if cookiecutter.offline != "excluded" %}
// offline_days: how long this device may keep a copy of their data; absent while working offline is off.
{%- endif %}
// display: allauth's label for the account; username is absent for somebody with no handle.
export type Session = {
  user: {
    id: string
    display: string
    username?: string
    email: string
    language?: string
    age_due?: string
    email_refused?: boolean
{%- if cookiecutter.offline != "excluded" %}
    offline_days?: number
{%- endif %}
  }
} | null

const SessionContext = createContext<Session>(null)

export function SessionProvider({ session, children }: { session: Session; children: ReactNode }) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  return useContext(SessionContext)
}
