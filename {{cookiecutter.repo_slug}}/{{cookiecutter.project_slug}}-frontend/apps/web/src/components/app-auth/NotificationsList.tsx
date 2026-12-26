'use client'

import { useState } from 'react'

import { EmptyState } from '@/components/app/EmptyState'
{%- if cookiecutter.offline != "excluded" %}
import { useOffline } from '@/components/app/OfflineProvider'
{%- endif %}
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
{%- if cookiecutter.offline != "excluded" %}
import { sendLater } from '@/lib/offline'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { NOTIFICATIONS_READ } from './NotificationBell'
import { toast } from 'sonner'

type Item = ApiType<'InboxItem'>
type Kind = ApiType<'NoticeKind'>
type ChannelState = Kind['channels'][string]

// The order a person reads them in. A channel the project added sorts after, by its name.
const CHANNEL_ORDER = ['inbox', 'email', 'push']

/** A kind's channels this person decides on, or staff decided for them: the webhook is neither. */
export function offeredChannels(kind: Kind): [string, ChannelState][] {
  const rank = (channel: string) => CHANNEL_ORDER.indexOf(channel) + 1 || CHANNEL_ORDER.length + 1
  return Object.entries(kind.channels)
    .filter(([, state]) => state.may_change || state.forced)
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
}

function channelLabel(channel: string, t: Translate): string {
  if (channel === 'inbox') return t('auth:profileNotificationsChannelInbox')
  if (channel === 'email') return t('auth:profileNotificationsChannelEmail')
  if (channel === 'push') return t('auth:profileNotificationsChannelPush')
  return channel
}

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

/** This person's notifications, unread first marked as such, and the kinds they may turn off. */
export function NotificationsList({ initialItems, initialKinds }: { initialItems: Item[]; initialKinds: Kind[] }) {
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

  const unread = items.some((item) => !item.read_at)
  // What a person decides, and what staff decided for them; the rest are neither theirs nor shown.
  const offered = kinds.filter((kind) => offeredChannels(kind).length > 0)

  // Every channel any kind offers, as the table's columns.
  const columns = [...new Set(offered.flatMap((kind) => offeredChannels(kind).map(([channel]) => channel)))]
  const grid = { gridTemplateColumns: `minmax(0, 1fr) repeat(${columns.length}, 5.5rem)` }

  return (
    <>
      <SettingsPanel
        title={t('auth:profileNotificationsInboxTitle')}
        description={t('auth:profileNotificationsInboxHint')}
        actions={
          unread && (
            <Button variant="outline" size="sm" disabled={pending === 'all'} onClick={markAllRead}>
              {t('auth:profileNotificationsMarkAllRead')}
            </Button>
          )
        }
      >
        {items.length === 0 ? (
          <EmptyState>{t('auth:profileNotificationsEmpty')}</EmptyState>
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
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending === item.id}
                      onClick={() => markRead(item.id)}
                    >
                      {t('auth:profileNotificationsMarkRead')}
                    </Button>
                  )}
                </li>
              )
            })}
          </SettingsRows>
        )}
      </SettingsPanel>
      {offered.length > 0 && (
        <SettingsPanel
          title={t('auth:profileNotificationsSettingsTitle')}
          description={t('auth:profileNotificationsSettingsHint')}
        >
          {/* Read row by row: each kind is a group naming its own checkboxes, so this header is for the eye. */}
          <div
            aria-hidden="true"
            style={grid}
            className="grid items-center gap-x-2 border-b border-border bg-muted/30 px-5 py-2 text-xs font-medium text-muted-foreground"
          >
            <span />
            {columns.map((channel) => (
              <span key={channel} className="text-center">
                {channelLabel(channel, t)}
              </span>
            ))}
          </div>
          <div className="divide-y divide-border">
            {offered.map((kind) => {
              const channels = new Map(offeredChannels(kind))
              // One line per thing staff said, however many channels they said it of.
              const forced = [
                ...new Set(
                  [...channels.values()]
                    .filter((state) => state.forced)
                    .map((state) =>
                      state.forced_reason
                        ? t('auth:profileNotificationsForcedBecause', { reason: state.forced_reason })
                        : t('auth:profileNotificationsForced')
                    )
                ),
              ]
              return (
                <fieldset key={kind.kind} style={grid} className="grid items-center gap-x-2 px-5 py-3">
                  <legend className="sr-only">{kind.label ?? kind.kind}</legend>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    {/* The legend names the group for a screen reader; this is its name for the eye. */}
                    <span className="text-sm font-medium" aria-hidden="true">
                      {kind.label ?? kind.kind}
                    </span>
                    {kind.description && <span className="text-sm text-muted-foreground">{kind.description}</span>}
                    {forced.map((said) => (
                      <span key={said} className="text-xs text-muted-foreground">
                        {said}
                      </span>
                    ))}
                  </div>
                  {columns.map((channel) => {
                    const state = channels.get(channel)
                    if (!state)
                      return (
                        <span key={channel} className="text-center text-muted-foreground" aria-hidden="true">
                          &ndash;
                        </span>
                      )
                    return (
                      <label key={channel} className="flex justify-center">
                        <input
                          type="checkbox"
                          checked={state.enabled}
                          disabled={state.forced || pending === `${kind.kind}:${channel}`}
                          onChange={(event) => choose(kind, channel, event.target.checked)}
                        />
                        <span className="sr-only">{channelLabel(channel, t)}</span>
                      </label>
                    )
                  })}
                </fieldset>
              )
            })}
          </div>
        </SettingsPanel>
      )}
    </>
  )
}
