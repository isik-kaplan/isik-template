import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { describedScopes } from '@/lib/scopes'

import { type ApiType, detailOf } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'

type Token = ApiType<'PersonalAccessToken'>
type Scope = { name: string; label: string }

const DAY = 24 * 60 * 60 * 1000
// Days from now, a number of their own, or as long as they may: which the backend fills in when left out.
const EXPIRIES = ['7', '30', '90', '365', 'days', 'longest'] as const
export type Expiry = (typeof EXPIRIES)[number]

/** Those somebody whose tokens may last `longest` days has to choose from; null for no limit, undefined where it
 *  isn't known. */
export function expiriesWithin(longest: number | null | undefined): Expiry[] {
  return EXPIRIES.filter((expiry) => Number.isNaN(Number(expiry)) || !longest || Number(expiry) < longest)
}

/** The whole days `typed` says, if that is from one up to `longest`. */
export function daysWithin(typed: string, longest: number | null | undefined): number | null {
  const days = /^\d{1,5}$/.test(typed.trim()) ? Number(typed) : 0
  return days > 0 && (!longest || days <= longest) ? days : null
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
  const [longest, setLongest] = useState<number | null | undefined>()
  const expiries = expiriesWithin(longest)
  const usual: Expiry = expiries.includes('30') ? '30' : 'longest'
  const [picked, setExpiry] = useState<Expiry | null>(null)
  const expiry = picked ?? usual
  const [days, setDays] = useState('')
  const [issued, setIssued] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  // Keyed by what is sent, so a retry after a lost answer, or after proving who it is, is the same act, not a second.
  const makingKey = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void Promise.all([api.personalAccessTokens(), api.personalAccessTokenScopes(), api.settings()]).then(
      ([listed, offered, settings]) => {
        if (!isMounted()) return
        setTokens(listed.data?.results ?? [])
        setLoaded(true)
        setScopes(offered.data ?? [])
        const limit = settings.data?.find(({ name }) => name === 'token_lifetime_days')
        setLongest(limit?.value as number | null | undefined)
      }
    )
  }, [isMounted])

  const labels: Record<Expiry, string> = {
    '7': t('tokensExpiryWeek'),
    '30': t('tokensExpiryMonth'),
    '90': t('tokensExpiryQuarter'),
    '365': t('tokensExpiryYear'),
    days: t('tokensExpiryDays'),
    longest: t('tokensExpiryAllowed'),
  }
  if (longest === null) labels.longest = t('tokensExpiryNever')
  else if (longest !== undefined) labels.longest = t('tokensExpiryLongest', { count: longest })

  async function make() {
    if (!name.trim()) {
      setError(t('tokensNameRequired'))
      return
    }
    const lasts = expiry === 'longest' ? undefined : daysWithin(expiry === 'days' ? days : expiry, longest)
    if (lasts === null) {
      setError(longest ? t('tokensDaysUpTo', { count: longest }) : t('tokensDaysRequired'))
      return
    }
    setError(undefined)
    setPending('new')
    const token = {
      name: name.trim(),
      scopes: chosen,
      expires_at: lasts === undefined ? undefined : new Date(Date.now() + lasts * DAY).toISOString(),
    }
    // The key covers what was chosen, not when it was sent: the expiry moves on with the clock.
    const key = makingKey.keyFor({ name: token.name, scopes: chosen, lasts })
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
    setExpiry(null)
    setDays('')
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
    expiries: expiries.map((value) => ({ value, label: labels[value] })),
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
    days,
    setDays,
    issued,
    setIssued,
    pending,
    error,
  }
}
