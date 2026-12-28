'use client'

import { useState } from 'react'

import { NOTIFICATIONS_READ } from '@/components/app-auth/NotificationBell'
{%- if cookiecutter.offline != "excluded" %}
import { useOffline } from '@/components/app/OfflineProvider'
{%- endif %}

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
{%- if cookiecutter.offline != "excluded" %}
import { sendLater } from '@/lib/offline'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { toast } from 'sonner'

type Item = ApiType<'InboxItem'>
type Kind = ApiType<'NoticeKind'>

/** Somebody's notifications and the kinds of them they may turn off: marking them read, and choosing. */
export function useNotifications({ initialItems, initialKinds }: { initialItems: Item[]; initialKinds: Kind[] }) {
  const { t } = useClientTranslation(['auth'])
  const [items, setItems] = useState(initialItems)
  const [kinds, setKinds] = useState(initialKinds)
  const [pending, setPending] = useState<string | null>(null)
{%- if cookiecutter.offline != "excluded" %}
  const { copy } = useOffline()
{%- endif %}

  // `null` is every item: when one already read was read shows nowhere, so it may as well move.
  function marked(id: string | null, at: string) {
    setItems((current) => current.map((item) => (id === null || item.id === id ? { ...item, read_at: at } : item)))
    window.dispatchEvent(new Event(NOTIFICATIONS_READ))
  }

  async function markRead(id: string) {
{%- if cookiecutter.offline != "excluded" %}
    setPending(id)
    // Set only for a 2xx: openapi-fetch puts anything else in `error`. Null where nothing answered at all.
    const answer = await createApi(apiOrigin())
      .markNotificationRead(id)
      .catch(() => null)
    setPending(null)
    const now = new Date().toISOString()
    if (!answer && (await sendLater(copy, (held) => held.update('inbox', id, { read_at: now })))) {
      marked(id, now)
      toast.info(t('auth:offlineWaits'))
      return
    }
    const data = answer?.data
{%- else %}
    setPending(id)
    // Set only for a 2xx: openapi-fetch puts anything else in `error`.
    const { data } = await createApi(apiOrigin()).markNotificationRead(id)
    setPending(null)
{%- endif %}
    if (data) {
      marked(id, data.read_at ?? new Date().toISOString())
      return
    }
    toast.error(t('auth:profileNotificationsMarkError'))
  }

  async function markAllRead() {
    setPending('all')
    const { response } = await createApi(apiOrigin()).markAllNotificationsRead()
    setPending(null)
    if (response.ok) {
      marked(null, new Date().toISOString())
      return
    }
    toast.error(t('auth:profileNotificationsMarkError'))
  }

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
    items,
    kinds,
    /** What waits for its answer: a notification's id, `all`, or `<kind>:<channel>`. */
    pending,
    markRead,
    markAllRead,
    choose,
  }
}
