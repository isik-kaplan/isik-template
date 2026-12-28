import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
{%- if cookiecutter.offline != "excluded" %}
import { forgetCopy, maySignOut, useDeviceCopy } from '@/lib/offline'
{%- endif %}
import { forgetPush } from '@/lib/push'
import { mustEnroll, requiredFrom, useSecondFactor } from '@/lib/secondFactor'
import { SECOND_FACTOR_ROUTE, getAuthApi } from '@/lib/session'

import { useIdempotencyKey } from '@isikk/core/hooks'
{% if cookiecutter.offline != "excluded" -%}
import { useSyncStatus } from '@isikk/core/sync/react'
{% endif -%}
import { router } from 'expo-router'

/** Who is signed in and what waits for them, and signing out. */
export function useHome() {
  const [user, setUser] = useState<{ email: string; age_due?: string; email_refused?: boolean } | undefined>()
  const trying = useIdempotencyKey()
  const [notTried, setNotTried] = useState(false)

  useEffect(() => {
    getAuthApi()
      .session()
      .then(({ data }) => setUser(data?.data.user))
  }, [])

  const secondFactor = useSecondFactor()
  const from = requiredFrom(secondFactor)
  useEffect(() => {
    // Nothing past setup answers them, so they go straight there rather than meet refusals.
    if (mustEnroll(secondFactor)) router.replace(SECOND_FACTOR_ROUTE)
  }, [secondFactor])

{%- if cookiecutter.offline != "excluded" %}
  const copy = useSyncStatus(useDeviceCopy())

{%- endif %}
  /** Has notices go to their address again, which they say is right. */
  async function tryEmailAgain() {
    const response = await getApi()
      .tryMyEmailAgain(trying.keyFor(null))
      .then((answer) => answer.response)
      .catch(() => undefined)
    setNotTried(!response?.ok)
    if (response?.ok) setUser((current) => current && { ...current, email_refused: false })
  }

  async function logout() {
{%- if cookiecutter.offline != "excluded" %}
    if (!(await maySignOut())) return
{%- endif %}
    // While still signed in, which forgetting the phone needs. Kept when it can't be, and moved at the next sign-in.
    await forgetPush().catch(() => undefined)
    await getAuthApi().logout()
{%- if cookiecutter.offline != "excluded" %}
    await forgetCopy().catch(() => undefined)
{%- endif %}
    router.replace('/login')
  }

  return {
    user,
    /** The day a second factor is asked for from, where one is. */
    from,
{%- if cookiecutter.offline != "excluded" %}
    copy,
{%- endif %}
    notTried,
    tryEmailAgain,
    logout,
  }
}
