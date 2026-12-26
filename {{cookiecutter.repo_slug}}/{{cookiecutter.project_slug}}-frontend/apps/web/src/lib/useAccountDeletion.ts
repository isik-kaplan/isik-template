'use client'

import { useState } from 'react'

{% if cookiecutter.offline != "excluded" -%}
import { useOffline } from '@/components/app/OfflineProvider'

{% endif -%}
import { useClientTranslation } from '@/i18n/client'

import { createApi } from './apiClients'
import { apiOrigin } from './apiOrigin'
import { DELETION_SCHEDULED_PATH } from './deletionScheduled'
import { useResumableAct } from './pendingAct'
import { broadcastSessionCleared } from './sessionChannel'
import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

/** Asking for the account to be deleted, in two presses. The backend first sends them off to prove it is them. */
export function useAccountDeletion() {
  const { t } = useClientTranslation(['auth'])
  const [confirming, setConfirming] = useState(false)
  const [asking, setAsking] = useState(false)
  const deleting = useIdempotencyKey()
{%- if cookiecutter.offline != "excluded" %}
  const { letGo } = useOffline()
{%- endif %}

  // Resumes on the way back from proving it's them.
  const ask = useResumableAct('account:request-deletion', async () => {
    setAsking(true)
    const { data } = await createApi(apiOrigin()).requestAccountDeletion(deleting.keyFor('me'))
    if (data) {
      deleting.used()
{%- if cookiecutter.offline != "excluded" %}
      // Nothing waiting can be sent any more.
      await letGo({ ask: false })
{%- endif %}
      // Every session of theirs is over, this tab's too: the other tabs sign out, and this one leaves in full.
      broadcastSessionCleared()
      const scheduled = new URL(DELETION_SCHEDULED_PATH, window.location.origin)
      scheduled.searchParams.set('on', data.deletes_at)
      window.location.href = scheduled.href
      return
    }
    setAsking(false)
    toast.error(t('auth:profileDeleteError'))
  })

  return {
    /** The first press was made, and the second is offered. */
    confirming,
    /** Asked, with no answer yet: nothing may be pressed. */
    asking,
    start: () => setConfirming(true),
    keep: () => setConfirming(false),
    confirm: () => ask(undefined),
  }
}
