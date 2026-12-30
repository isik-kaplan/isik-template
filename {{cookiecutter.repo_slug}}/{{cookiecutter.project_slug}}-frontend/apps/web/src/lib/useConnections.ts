'use client'

import { usePathname, useRouter } from 'next/navigation'

import { useEffect, useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { proveFor, storage, useResumableAct } from '@/lib/pendingAct'
import { postForm } from '@/lib/postForm'
import { provePath } from '@/lib/reauthentication'
import { socialProviders } from '@/lib/socialProviders'

import { detailOf } from '@isikk/core/allauth'
import { toast } from 'sonner'

// allauth's own code for a connect the backend's re-authentication gate turned back.
const REAUTHENTICATION_REQUIRED_ERROR = 'reauthentication_required'
// The provider last asked for: a refusal comes back by a redirect, which doesn't say which it was.
const CONNECTING_KEY = 'connecting-provider'

export type ProviderAccount = {
  id: number
  provider: { id: string; name: string }
  uid: string
  display: { name: string }
}

type Linked = { provider: string; account: string }

/** The other accounts this one signs in with, and disconnecting one. */
export function useConnections({
  initialProviders,
  connectError,
  connectAction,
  callbackUrl,
}: {
  initialProviders: ProviderAccount[]
  connectAction: string
  callbackUrl: string
  // A failed connect arrives as a query param: shown inline, not as a toast nobody was watching
  // for, then stripped from the URL so a refresh doesn't repeat it.
  connectError?: string
}) {
  const { t } = useClientTranslation(['auth'])
  const [connected, setConnected] = useState(initialProviders)
  // Captured at mount: stripping it from the URL re-renders without `error`.
  const [connectErrorShown] = useState(connectError)
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!connectError) return
    // Refused until they prove it is them: off to prove it, then back here.
    if (connectError !== REAUTHENTICATION_REQUIRED_ERROR) router.replace(pathname)
    else {
      const provider = storage()?.getItem(CONNECTING_KEY)
      router.replace(provider ? proveFor('connections:connect', provider) : provePath(pathname))
    }
  }, [connectError, pathname, router])

  // allauth's codes for a failed connect; anything else gets a generic message.
  function getErrorMessage() {
    switch (connectErrorShown) {
      case undefined:
      case REAUTHENTICATION_REQUIRED_ERROR:
        return null
      case 'cancelled':
        return t('auth:profileConnectionsCancelled')
      case 'connected_other':
        return t('auth:profileConnectionsConnectedOther')
      case 'permission_denied':
        return t('auth:profileConnectionsPermissionDenied')
      default:
        return t('auth:profileConnectionsConnectError')
    }
  }
  const errorMessage = getErrorMessage()

  const connect = useResumableAct('connections:connect', async (provider: string) => {
    storage()?.setItem(CONNECTING_KEY, provider)
    await postForm(connectAction, { provider, callback_url: callbackUrl, process: 'connect' })
  })

  const disconnect = useResumableAct('connections:disconnect', async ({ provider, account }: Linked) => {
    const { data, error } = await createAuthApi(authOrigin()).disconnectProvider(provider, account)

    if (data) {
      setConnected(data.data as ProviderAccount[])
      toast.success(t('auth:profileConnectionsDisconnected'))
      return
    }

    toast.error(detailOf(error) ?? t('auth:profileConnectionsDisconnectError'))
  })

  const providers = socialProviders()

  return { errorMessage, providers, connect, disconnect, connected }
}
