'use client'

import { useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { toast } from 'sonner'

type Kind = ApiType<'NoticeKind'>

/** The kinds of notification somebody gets, and choosing where each one reaches them. */
export function useNotificationSettings(initialKinds: Kind[]) {
  const { t } = useClientTranslation(['auth'])
  const [kinds, setKinds] = useState(initialKinds)
  const [pending, setPending] = useState<string | null>(null)

  async function choose(kind: Kind, channel: string, on: boolean) {
    setPending(`${kind.kind}:${channel}`)
    const { data } = await createApi(apiOrigin()).chooseNotifications(kind.kind, on, channel)
    setPending(null)
    if (data) {
      // What they get there now is what they chose: a channel they may change isn't forced.
      setKinds((current) =>
        current.map((each) =>
          each.kind === kind.kind
            ? { ...each, channels: { ...each.channels, [channel]: { ...each.channels[channel], enabled: on } } }
            : each
        )
      )
      toast.success(t('auth:profileNotificationsSaved'))
      return
    }
    toast.error(t('auth:profileNotificationsSaveError'))
  }

  return {
    kinds,
    /** What waits for its answer, as `<kind>:<channel>`. */
    pending,
    choose,
  }
}
