'use client'

import { useState, useSyncExternalStore } from 'react'

import type { Scope } from '@/components/app-applications/ScopeChecklist'

import { useClientTranslation } from '@/i18n/client'
import { describedScopes } from '@/lib/oauthScopes'
import { hasPendingAct } from '@/lib/pendingAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type Token = ApiType<'PersonalAccessToken'>

// The act waiting is in this page's address and session storage, which nothing here changes from under it.
const staysPut = () => () => {}

/** Whether a moment has passed - read when the list renders, which is close enough for "expired". */
export function hasPassed(iso: string, now: number = Date.now()): boolean {
  return new Date(iso).getTime() <= now
}

export function day(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Somebody's tokens: the one just made, which is shown once, and deleting one. */
export function usePersonalAccessTokens({ initialTokens, scopes }: { initialTokens: Token[]; scopes: Scope[] }) {
  const { t } = useClientTranslation(['auth'])
  const [tokens, setTokens] = useState(initialTokens)
  const [making, setMaking] = useState(false)
  // Back from proving who's making one, the form comes back too, to send it again. Read in the browser alone, where the
  // act is kept: the server's render and hydration's say no.
  const resumed = useSyncExternalStore(
    staysPut,
    () => hasPendingAct('tokens:make'),
    () => false
  )
  if (resumed && !making) setMaking(true)
  const [issued, setIssued] = useState<string | null>(null)
  const described = describedScopes(scopes)

  function made(token: Token) {
    setTokens((current) => [token, ...current])
    setIssued(token.token ?? null)
    setMaking(false)
  }

  function life(token: Token): string {
    if (!token.expires_at) return t('auth:profileTokensNeverExpires')
    if (hasPassed(token.expires_at)) return t('auth:profileTokensExpired', { date: day(token.expires_at) })
    return t('auth:profileTokensExpires', { date: day(token.expires_at) })
  }

  return {
    tokens,
    described,
    life,
    making,
    setMaking,
    issued,
    setIssued,
    made,
    /** Takes a deleted one off the list. */
    forget: (id: string) => setTokens((current) => current.filter((token) => token.id !== id)),
  }
}
