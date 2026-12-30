import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import {
  type Application,
  type ApplicationForm,
  DEVICE_GRANT,
  type Grant,
  REDIRECT_GRANT,
  type Scope,
  missingFrom,
  redirectUrisFrom,
  refusalMessage,
} from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'

import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

export type Registration = ApplicationForm & { grant: Grant; clientType: Application['client_type'] }

const BLANK: Registration = {
  name: '',
  description: '',
  redirectUris: '',
  scopes: [],
  grant: REDIRECT_GRANT,
  clientType: 'confidential',
}

/** Registering an application. The backend first asks them to prove it is them. */
export function useRegisterApplication() {
  const { t } = useTranslation()
  const [form, setForm] = useState(BLANK)
  const [scopes, setScopes] = useState<Scope[]>([])
  const [issued, setIssued] = useState<{ id: number; clientId: string; secret: string } | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  // Keyed by what is sent, so a retry after a lost answer is the same registration, not a second.
  const registering = useIdempotencyKey()
  const isMounted = useIsMounted()

  useEffect(() => {
    void getApi()
      .delegatableScopes()
      .then(({ data }) => setScopes(data ?? []))
  }, [])

  async function register() {
    const missing = missingFrom(form, form.grant, t)
    setError(missing)
    if (missing) return
    setBusy(true)
    // A device keeps no secret and is sent back nowhere, whatever the hidden choices last held.
    const device = form.grant === DEVICE_GRANT
    const application = {
      name: form.name.trim(),
      description: form.description.trim(),
      authorization_grant_type: form.grant,
      client_type: device ? ('public' as const) : form.clientType,
      redirect_uris: device ? [] : redirectUrisFrom(form.redirectUris),
      requested_scopes: form.scopes,
    }
    const { data, error: refusal } = await getApi().registerOAuthApplication(
      application,
      registering.keyFor(application)
    )
    setBusy(false)
    if (!data) {
      setError(refusalMessage(refusal, t('registerApplicationError')))
      return
    }
    // A public one has no secret to show, so there is nothing to stop for.
    if (data.client_secret) setIssued({ id: data.id, clientId: data.client_id, secret: data.client_secret })
    else if (isMounted()) open(data.id)
  }

  return {
    form,
    change: (changed: Partial<Registration>) => setForm((current) => ({ ...current, ...changed })),
    /** What it may ask to do, beyond signing people in. */
    scopes,
    /** The secret it was given: the only time it can be read. */
    issued,
    error,
    busy,
    register,
    open,
  }
}

/** In this screen's place, so going back from the application leads to the list. */
function open(id: number) {
  router.replace(`/profile/registered/${id}`)
}
