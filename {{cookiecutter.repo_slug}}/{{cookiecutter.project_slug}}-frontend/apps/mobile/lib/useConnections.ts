import { useCallback, useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { type ProviderToken } from '@/lib/nativeSignIn'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, needsReauthentication } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'

type ProviderAccount = { id: number; provider: { id: string; name: string }; uid: string; display: { name: string } }

/** The other accounts this one signs in with: connecting and disconnecting them. */
export function useConnections() {
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<ProviderAccount[]>([])
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const { data } = await getAuthApi().providers()
    if (isMounted()) setAccounts(data?.data ?? [])
  }, [isMounted])

  useEffect(() => {
    read()
  }, [read])

  async function disconnect(providerId: string, uid: string) {
    const { data } = await getAuthApi().disconnectProvider(providerId, uid)
    if (data) setAccounts(data.data)
  }

  /** The on-device picker gives a token, which allauth adds to whoever is signed in. */
  async function connect(signIn: () => Promise<ProviderToken | null>) {
    setConnecting(true)
    setError(undefined)
    try {
      const token = await signIn()
      if (!token) return // A cancelled picker is no failure.
      const api = getAuthApi()
      const { data, error: response, response: http } = await api.connectWithProviderToken(token.provider, token.token)
      if (!isMounted()) return
      if (data) {
        await read()
        return
      }
      // The fetch underneath has already sent them to prove it is them; they press again once back.
      if (needsReauthentication(response)) return
      setError(
        tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('profileConnectionsConnectError')
      )
    } catch {
      if (isMounted()) setError(t('profileConnectionsConnectError'))
    } finally {
      if (isMounted()) setConnecting(false)
    }
  }

  return { disconnect, connect, accounts, connecting, error }
}
