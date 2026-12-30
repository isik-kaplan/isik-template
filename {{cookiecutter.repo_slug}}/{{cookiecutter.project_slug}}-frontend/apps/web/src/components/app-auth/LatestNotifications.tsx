'use client'

import { NotificationRow } from '@/components/app-auth/NotificationRow'
import { EmptyState } from '@/components/app/EmptyState'
import { Button } from '@/components/base/button'
import { PopoverTitle } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'
import { useWhen } from '@/lib/useDays'
import { useInbox } from '@/lib/useInbox'
import { useLatestNotifications } from '@/lib/useLatestNotifications'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

function Latest({ items: initialItems, unread: initialUnread }: { items: ApiType<'InboxItem'>[]; unread: number }) {
  const { items, pending, markRead } = useInbox({ initialItems, initialUnread })
  const { moment } = useWhen()
  const { t } = useClientTranslation(['auth'])
  if (items.length === 0) return <EmptyState>{t('auth:profileNotificationsEmpty')}</EmptyState>
  return (
    <ul className="max-h-[min(28rem,60vh)] divide-y divide-border overflow-y-auto">
      {items.map((item) => (
        <NotificationRow
          key={item.id}
          item={item}
          when={moment(item.created_at)}
          pending={pending === item.id}
          onRead={() => markRead(item.id)}
          compact
        />
      ))}
    </ul>
  )
}

/** The newest few notifications, for the panel under the bell. */
export function LatestNotifications({ unread }: { unread: number }) {
  const { t } = useClientTranslation(['auth'])
  const items = useLatestNotifications()
  const { pending, markAllRead } = useInbox({ initialItems: [], initialUnread: unread })

  return (
    <>
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <PopoverTitle className="font-heading font-semibold">{t('auth:profileNotificationsTab')}</PopoverTitle>
        {unread > 0 && (
          <Button variant="ghost" size="sm" disabled={pending === 'all'} onClick={markAllRead}>
            {t('auth:profileNotificationsMarkAllRead')}
          </Button>
        )}
      </div>
      {items ? (
        <Latest items={items} unread={unread} />
      ) : (
        <p role="status" className="px-4 py-8 text-center text-muted-foreground">
          {items === null ? t('auth:notificationsNotLoaded') : t('auth:notificationsLoading')}
        </p>
      )}
      {/* A plain link: on admin.<domain> Next would prefetch it across hosts, which CORS refuses. */}
      <a
        href="/profile/notifications"
        className="border-t border-border px-4 py-3 text-center font-medium hover:bg-muted focus-visible:bg-muted"
      >
        {t('auth:notificationsSeeAll')}
      </a>
    </>
  )
}
