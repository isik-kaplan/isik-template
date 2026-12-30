'use client'

import { NotificationRow } from '@/components/app-auth/NotificationRow'
import { DayCards } from '@/components/app/DayCards'

import { useInbox } from '@/lib/useInbox'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** One page of this person's notifications by day, the unread marked as such. */
export function NotificationsList({ initialItems }: { initialItems: ApiType<'InboxItem'>[] }) {
  const { items, pending, markRead } = useInbox({ initialItems, initialUnread: 0 })

  return (
    <DayCards rows={items} at={(item) => item.created_at}>
      {(item, time) => (
        <NotificationRow
          key={item.id}
          item={item}
          when={time}
          pending={pending === item.id}
          onRead={() => markRead(item.id)}
        />
      )}
    </DayCards>
  )
}
