import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
{%- if cookiecutter.offline != "excluded" %}
import { forgetCopy } from '@/lib/offline'
{%- endif %}
import { getAuthApi } from '@/lib/session'

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

import { freshIdempotencyKey } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

type Deletion = components['schemas']['AccountDeletion']

/** Asking for the account to be deleted, in two presses; the backend first sends them off to prove it is them. */
export function useAccountDeletion() {
  const [deletion, setDeletion] = useState<Deletion | undefined>()
  const [confirming, setConfirming] = useState(false)
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .accountDeletion()
      .then(({ data }) => {
        if (isMounted()) setDeletion(data)
      })
  }, [isMounted])

  async function ask() {
    setAsking(true)
    setFailed(false)
    const { data } = await getApi().requestAccountDeletion(freshIdempotencyKey()['Idempotency-Key'])
    if (!data) {
      setAsking(false)
      setFailed(true)
      return
    }
    // The session is already over on the server; this forgets its token here too.
    await getAuthApi().logout()
{%- if cookiecutter.offline != "excluded" %}
    await forgetCopy().catch(() => undefined)
{%- endif %}
    router.replace({ pathname: '/deletion-scheduled', params: { on: data.deletes_at } })
  }

  return {
    /** How deleting goes here; undefined until the server said. */
    deletion,
    /** The first press was made, and the second is offered. */
    confirming,
    /** Asked, with no answer yet: nothing may be pressed. */
    asking,
    failed,
    start: () => setConfirming(true),
    keep: () => setConfirming(false),
    confirm: ask,
  }
}
