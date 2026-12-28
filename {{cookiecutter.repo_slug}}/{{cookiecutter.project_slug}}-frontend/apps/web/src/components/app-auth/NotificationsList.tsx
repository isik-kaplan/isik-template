'use client'

import Link from 'next/link'

import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Button, buttonVariants } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { useInbox } from '@/lib/useInbox'
import { cn } from '@/lib/utils'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Item = ApiType<'InboxItem'>

/** What a notification says: the backend renders it, in the request's language, from what its notice carried. */
export function messageOf(item: Item, t: Translate): string {
  return item.message ?? t('auth:notificationSomethingChanged')
}

function actorOf(item: Item, t: Translate): string | null {
  if (item.actor === 'self') return t('auth:profileNotificationsByYou')
  if (item.actor === 'staff') return t('auth:profileNotificationsByStaff')
  if (item.actor === 'other') return t('auth:profileNotificationsByOther')
  return null
}

export function moment(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** One page of this person's notifications, the unread marked as such, under its filters and over its page links. */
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

  return (
    <SettingsPanel
      title={t('auth:profileNotificationsInboxTitle')}
      description={t('auth:profileNotificationsInboxHint')}
      actions={
        <>
          {unread > 0 && (
            <Button variant="outline" size="sm" disabled={pending === 'all'} onClick={markAllRead}>
              {t('auth:profileNotificationsMarkAllRead')}
            </Button>
          )}
          <Link
            href="/profile/notification-settings"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
          >
            {t('auth:profileNotificationsSettingsLink')}
          </Link>
        </>
      }
    >
      {filters && <div className="border-b border-border px-5 py-3">{filters}</div>}
      {items.length === 0 ? (
        <EmptyState>{t(filtered ? 'auth:profileNotificationsNoMatches' : 'auth:profileNotificationsEmpty')}</EmptyState>
      ) : (
        <SettingsRows>
          {items.map((item) => {
            const actor = actorOf(item, t)
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
                <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                  <span className={item.read_at ? 'text-sm' : 'text-sm font-semibold'}>{messageOf(item, t)}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {actor ? `${moment(item.created_at)} · ${actor}` : moment(item.created_at)}
                  </span>
                </div>
                {!item.read_at && (
                  <Button variant="outline" size="sm" disabled={pending === item.id} onClick={() => markRead(item.id)}>
                    {t('auth:profileNotificationsMarkRead')}
                  </Button>
                )}
              </li>
            )
          })}
        </SettingsRows>
      )}
      {paginator && <div className="border-t border-border px-5 py-3">{paginator}</div>}
    </SettingsPanel>
  )
}
