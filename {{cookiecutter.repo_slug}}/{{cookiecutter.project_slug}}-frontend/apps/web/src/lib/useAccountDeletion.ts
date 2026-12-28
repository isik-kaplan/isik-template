'use client'

import { useState } from 'react'

{% if cookiecutter.offline != "excluded" -%}
import { useOffline } from '@/components/app/OfflineProvider'

{% endif -%}
import { useClientTranslation } from '@/i18n/client'

import { DELETION_SCHEDULED_PATH } from './deletionScheduled'
import { broadcastSessionCleared } from './sessionChannel'
import { usePageAct } from './usePageAct'

/** Asking for the account to be deleted, in two presses. The backend first sends them off to prove it is them. */
export function useAccountDeletion() {
  const { t } = useClientTranslation(['auth'])
  const [confirming, setConfirming] = useState(false)
{%- if cookiecutter.offline != "excluded" %}
  const { letGo } = useOffline()
{%- endif %}

  const { run, isRunning } = usePageAct(
    'account:request-deletion',
    (api, _: void, { key }) => api.requestAccountDeletion(key),
    {
      said: () => ({ failed: t('auth:profileDeleteError') }),
      leaves: true,
      onDone: ({ deletes_at }) => {
        void leave(deletes_at)
        return false
      },
    }
  )

  async function leave(deletesAt: string) {
{%- if cookiecutter.offline != "excluded" %}
    // Nothing waiting can be sent any more.
    await letGo({ ask: false })
{%- endif %}
    // Every session of theirs is over, this tab's too: the other tabs sign out, and this one leaves in full.
    broadcastSessionCleared()
    const scheduled = new URL(DELETION_SCHEDULED_PATH, window.location.origin)
    scheduled.searchParams.set('on', deletesAt)
    window.location.href = scheduled.href
  }

  return {
    /** The first press was made, and the second is offered. */
    confirming,
    /** Asked, with no answer yet: nothing may be pressed. */
    asking: isRunning,
    start: () => setConfirming(true),
    keep: () => setConfirming(false),
    confirm: () => run(),
  }
}
