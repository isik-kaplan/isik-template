'use client'

import {
  Bell,
  // The bell is for a kind without an icon of its own.
{%- if cookiecutter.oauth_provider != "excluded" %}
  Blocks,
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  CreditCard,
{%- endif %}
{%- if cookiecutter.data_export != "excluded" or cookiecutter.people_export != "excluded" %}
  Download,
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  Headset,
{%- endif %}
  type LucideIcon,
  Megaphone,
  ShieldCheck,
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  Terminal,
{%- endif %}
} from 'lucide-react'

import { EventRow } from '@/components/app/DayCards'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { noticeStep } from '@/lib/noticeStep'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Item = ApiType<'InboxItem'>

// By the kind's name; one that isn't here shows a bell.
const ICONS: Record<string, LucideIcon | undefined> = {
  account_changed: ShieldCheck,
  second_factor_reset: ShieldCheck,
  second_factor_reminder: ShieldCheck,
  signed_out_by_policy: ShieldCheck,
  one_off: Megaphone,
  one_off_forced: Megaphone,
  one_off_marketing: Megaphone,
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  token_created: Terminal,
  token_revoked: Terminal,
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  support_session_started: Headset,
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
  application_reviewed: Blocks,
  application_taken_down: Blocks,
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
  data_export: Download,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
  people_export: Download,
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  subscription_changed: CreditCard,
  subscription_renewed: CreditCard,
  subscription_updated: CreditCard,
  trial_ending: CreditCard,
{%- endif %}
}

/** What a notification says: the backend renders it, in the request's language, from what its notice carried. */
export function messageOf(item: Pick<Item, 'message'>, t: Translate): string {
  return item.message ?? t('auth:notificationSomethingChanged')
}

function actorOf(item: Item, t: Translate): string | null {
  if (item.actor === 'self') return t('auth:profileNotificationsByYou')
  if (item.actor === 'staff') return t('auth:profileNotificationsByStaff')
  if (item.actor === 'other') return t('auth:profileNotificationsByOther')
  return null
}

/** One notification: its heading, what it says where that is more, who did it and when,
 *  where to go on from it, and a dot that marks it read. */
export function NotificationRow({
  item,
  when,
  pending,
  onRead,
  compact = false,
}: {
  item: Item
  when: string
  pending: boolean
  onRead: () => void
  /** In the bell's panel, which is too narrow for a column of times. */
  compact?: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const unread = !item.read_at
  const actor = actorOf(item, t)
  const step = noticeStep(item, t)
  return (
    <EventRow
      icon={ICONS[item.kind] ?? Bell}
      lit={unread}
      title={item.title || messageOf(item, t)}
      strong={unread}
      at={item.created_at}
      when={when}
      compact={compact}
      end={
        <span className="flex size-6 shrink-0 items-center justify-center">
          {unread && (
            <button
              type="button"
              aria-label={t('auth:profileNotificationsMarkRead')}
              title={t('auth:profileNotificationsMarkRead')}
              disabled={pending}
              onClick={onRead}
              className="flex size-6 cursor-pointer items-center justify-center outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <span className="size-2 rounded-full bg-primary" />
            </button>
          )}
        </span>
      }
    >
      {item.title && <span className="text-muted-foreground">{messageOf(item, t)}</span>}
      {actor && <span className="text-muted-foreground">{actor}</span>}
      {step && (
        // A plain link: on admin.<domain>, where the bell is too, Next would prefetch it across hosts.
        <a
          href={step.href}
          className="w-fit font-medium text-primary-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {step.label}
        </a>
      )}
    </EventRow>
  )
}
