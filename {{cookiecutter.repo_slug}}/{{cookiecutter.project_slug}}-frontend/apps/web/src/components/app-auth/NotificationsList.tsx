'use client'

import type { ReactNode } from 'react'

import { NotificationRow } from '@/components/app-auth/NotificationRow'
import { EmptyState } from '@/components/app/EmptyState'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useDays } from '@/lib/useDays'
import { useInbox } from '@/lib/useInbox'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Item = ApiType<'InboxItem'>

/** One page of this person's notifications by day, the unread marked as such, under its filters and over its page
 *  links. */
export function NotificationsList({
  initialItems,
  initialUnread,
  filtered = false,
  filters,
  paginator,
}: {
  initialItems: Item[]
  /** On every page, so all of them can be marked read from any. */
  initialUnread: number
  filtered?: boolean
  filters?: ReactNode
  paginator?: ReactNode
}) {
  const { t } = useClientTranslation(['auth'])
  const { items, unread, pending, markRead, markAllRead } = useInbox({ initialItems, initialUnread })
  const { days, time } = useDays(items, (item) => item.created_at)

  return (
    <div className="flex flex-col gap-6">
      {(filters || unread > 0) && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          {filters}
          {unread > 0 && (
            <Button variant="outline" size="sm" disabled={pending === 'all'} onClick={markAllRead}>
              {t('auth:profileNotificationsMarkAllRead')}
            </Button>
          )}
        </div>
      )}
      {items.length === 0 && (
        <EmptyState>{t(filtered ? 'auth:profileNotificationsNoMatches' : 'auth:profileNotificationsEmpty')}</EmptyState>
      )}
      {days.map(({ day, heading, rows }) => (
        <section key={day} aria-label={heading} className="flex flex-col gap-2">
          <h2 className="font-heading text-sm font-semibold">{heading}</h2>
          <ul className="divide-y divide-border border border-border bg-card">
            {rows.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                when={time(item.created_at)}
                pending={pending === item.id}
                onRead={() => markRead(item.id)}
              />
            ))}
          </ul>
        </section>
      ))}
      {paginator}
    </div>
  )
}
