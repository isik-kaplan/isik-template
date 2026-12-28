'use client'

import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel } from '@/components/app/SettingsPanel'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { useNotificationSettings } from '@/lib/useNotificationSettings'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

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

/** The kinds of notification a person may turn off, and on which channels they get each. */
export function NotificationSettings({ initialKinds }: { initialKinds: Kind[] }) {
  const { t } = useClientTranslation(['auth'])
  const { kinds, pending, choose } = useNotificationSettings(initialKinds)

  // What a person decides, and what staff decided for them; the rest are neither theirs nor shown.
  const offered = kinds.filter((kind) => offeredChannels(kind).length > 0)
  if (offered.length === 0) {
    return (
      <SettingsPanel title={t('auth:profileNotificationsSettingsTitle')}>
        <EmptyState>{t('auth:profileNotificationsNothingToChoose')}</EmptyState>
      </SettingsPanel>
    )
  }

  // Every channel any kind offers, as the table's columns.
  const columns = [...new Set(offered.flatMap((kind) => offeredChannels(kind).map(([channel]) => channel)))]
  const grid = { gridTemplateColumns: `minmax(0, 1fr) repeat(${columns.length}, 5.5rem)` }

  return (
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
  )
}
