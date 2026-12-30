'use client'

import { useEffect, useState } from 'react'
{%- if cookiecutter.offline != "excluded" %}

import { useOffline } from '@/components/app/OfflineProvider'
{%- endif %}

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { onRead, tellRead } from '@/lib/notificationsRead'
{%- if cookiecutter.offline != "excluded" %}
import { sendLater } from '@/lib/offline'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { toast } from 'sonner'

type Item = ApiType<'InboxItem'>

/** One page of somebody's notifications, and marking them read. */
export function useInbox({ initialItems, initialUnread }: { initialItems: Item[]; initialUnread: number }) {
  const { t } = useClientTranslation(['auth'])
  const [items, setItems] = useState(initialItems)
  const [unread, setUnread] = useState(initialUnread)
  // Counted anew by the server, for a page that stays while what it lists changes.
  const [counted, setCounted] = useState(initialUnread)
  if (counted !== initialUnread) {
    setCounted(initialUnread)
    setUnread(initialUnread)
  }
  const [pending, setPending] = useState<string | null>(null)
{%- if cookiecutter.offline != "excluded" %}
  const { copy } = useOffline()
{%- endif %}

  // Here as elsewhere on the page, the bell's panel say. `null` is every item: when one already read was read shows nowhere, so it may as well move.
  useEffect(
    () =>
      onRead((id, at) => {
        setItems((current) => current.map((item) => (id === null || item.id === id ? { ...item, read_at: at } : item)))
        setUnread((current) => (id === null ? 0 : Math.max(current - 1, 0)))
      }),
    []
  )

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
      tellRead(id, now)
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
      tellRead(id, data.read_at ?? new Date().toISOString())
      return
    }
    toast.error(t('auth:profileNotificationsMarkError'))
  }

  async function markAllRead() {
    setPending('all')
    const { response } = await createApi(apiOrigin()).markAllNotificationsRead()
    setPending(null)
    if (response.ok) {
      tellRead(null, new Date().toISOString())
      return
    }
    toast.error(t('auth:profileNotificationsMarkError'))
  }

  return {
    items,
    /** How many are unread on every page, not only this one. */
    unread,
    /** What waits for its answer: a notification's id, or `all`. */
    pending,
    markRead,
    markAllRead,
  }
}
