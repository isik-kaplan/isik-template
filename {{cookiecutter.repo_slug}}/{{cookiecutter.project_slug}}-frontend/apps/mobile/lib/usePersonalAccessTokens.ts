import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { describedScopes } from '@/lib/scopes'

import { type ApiType, detailOf } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'

type Token = ApiType<'PersonalAccessToken'>
type Scope = { name: string; label: string }

const DAY = 24 * 60 * 60 * 1000
// Days from now, or never: as long as their longest lifetime allows, which the backend fills in when left out.
export const EXPIRIES = ['7', '30', '90', '365', 'lifetime'] as const
type Expiry = (typeof EXPIRIES)[number]

/** When a token chosen to last `expiry` stops working, counted from `now`; none for the lifetime. */
function expiresAt(expiry: Expiry, now: number): string | undefined {
  return expiry === 'lifetime' ? undefined : new Date(now + Number(expiry) * DAY).toISOString()
}

/** Somebody's tokens: making one, shown once, and deleting one. */
export function usePersonalAccessTokens() {
  const { t, i18n } = useTranslation()
  const [tokens, setTokens] = useState<Token[]>([])
  const [loaded, setLoaded] = useState(false)
  const [scopes, setScopes] = useState<Scope[]>([])
  const [making, setMaking] = useState(false)
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [expiry, setExpiry] = useState<Expiry>('30')
  const [issued, setIssued] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  // Keyed by what is sent, so a retry after a lost answer, or after proving who it is, is the same act, not a second.
  const makingKey = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void Promise.all([api.personalAccessTokens(), api.personalAccessTokenScopes()]).then(([listed, offered]) => {
      if (!isMounted()) return
      setTokens(listed.data?.results ?? [])
      setLoaded(true)
      setScopes(offered.data ?? [])
    })
  }, [isMounted])

  const labels: Record<Expiry, string> = {
    '7': t('tokensExpiryWeek'),
    '30': t('tokensExpiryMonth'),
    '90': t('tokensExpiryQuarter'),
    '365': t('tokensExpiryYear'),
    lifetime: t('tokensExpiryLifetime'),
  }

  async function make() {
    if (!name.trim()) {
      setError(t('tokensNameRequired'))
      return
    }
    setError(undefined)
    setPending('new')
    const token = { name: name.trim(), scopes: chosen, expires_at: expiresAt(expiry, Date.now()) }
    // The key covers what was chosen, not when it was sent: the expiry moves on with the clock.
    const key = makingKey.keyFor({ name: token.name, scopes: chosen, expiry })
    const { data, error: refusal } = await getApi().makePersonalAccessToken(token, key)
    if (!isMounted()) return
    setPending(null)
    if (!data) {
      setError(detailOf(refusal) ?? t('tokensMakeError'))
      return
    }
    makingKey.used()
    setTokens((current) => [data, ...current])
    setIssued(data.token)
    setMaking(false)
    setName('')
    setChosen([])
    setExpiry('30')
  }

  async function remove(id: string) {
    setError(undefined)
    setPending(id)
    const { error: refusal, response } = await getApi().deletePersonalAccessToken(id, deleting.keyFor(id))
    if (!isMounted()) return
    setPending(null)
    if (!response.ok) {
      setError(detailOf(refusal) ?? t('tokensDeleteError'))
      return
    }
    deleting.used()
    setTokens((current) => current.filter((token) => token.id !== id))
  }

  const described = describedScopes(scopes)
  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  function life(token: Token): string {
    if (!token.expires_at) return t('tokensNeverExpires')
    const date = day.format(new Date(token.expires_at))
    return new Date(token.expires_at).getTime() <= Date.now()
      ? t('tokensExpired', { date })
      : t('tokensExpires', { date })
  }

  return {
    labels,
    described,
    day,
    make,
    remove,
    life,
    tokens,
    loaded,
    scopes,
    making,
    setMaking,
    name,
    setName,
    chosen,
    setChosen,
    expiry,
    setExpiry,
    issued,
    setIssued,
    pending,
    error,
  }
}
