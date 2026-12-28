'use client'

import { usePathname, useRouter } from 'next/navigation'

import { useEffect, useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { provePath } from '@/lib/reauthentication'
import { socialProviders } from '@/lib/socialProviders'

import { detailOf } from '@isikk/core/allauth'
import { toast } from 'sonner'

// allauth's own code for a connect the backend's re-authentication gate turned back.
const REAUTHENTICATION_REQUIRED_ERROR = 'reauthentication_required'

export type ProviderAccount = {
  id: number
  provider: { id: string; name: string }
  uid: string
  display: { name: string }
}

/** The other accounts this one signs in with, and disconnecting one. */
export function useConnections({
  initialProviders,
  connectError,
}: {
  initialProviders: ProviderAccount[]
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
    router.replace(connectError === REAUTHENTICATION_REQUIRED_ERROR ? provePath(pathname) : pathname)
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

  async function handleDisconnect(providerId: string, account: string) {
    const { data, error } = await createAuthApi(authOrigin()).disconnectProvider(providerId, account)

    if (data) {
      setConnected(data.data as ProviderAccount[])
      toast.success(t('auth:profileConnectionsDisconnected'))
      return
    }

    toast.error(detailOf(error) ?? t('auth:profileConnectionsDisconnectError'))
  }

  const providers = socialProviders()

  return { errorMessage, providers, handleDisconnect, connected }
}
