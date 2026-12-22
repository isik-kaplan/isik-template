import { useEffect, useState } from 'react'

import { ErrorText, Heading, ListRow, Screen, Text } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import type { TFunction } from 'i18next'
import { StyleSheet, Switch, View } from 'react-native'

type Kind = ApiType<'NoticeKind'>
type ChannelState = Kind['channels'][string]

// The order a person reads them in. A channel the project added sorts after, by its name.
const CHANNEL_ORDER = ['inbox', 'email', 'push']

/** A kind's channels this person decides on, or staff decided for them: the webhook is neither. */
function offeredChannels(kind: Kind): [string, ChannelState][] {
  const rank = (channel: string) => CHANNEL_ORDER.indexOf(channel) + 1 || CHANNEL_ORDER.length + 1
  return Object.entries(kind.channels)
    .filter(([, state]) => state.may_change || state.forced)
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
}

function channelLabel(channel: string, t: TFunction): string {
  if (channel === 'inbox') return t('notificationSettingsChannelInbox')
  if (channel === 'email') return t('notificationSettingsChannelEmail')
  if (channel === 'push') return t('notificationSettingsChannelPush')
  return channel
}

/** Which notifications this person gets, and where: each kind's channels they may turn off, and those staff decided. */
export default function NotificationSettings() {
  const { t } = useTranslation()
  const [kinds, setKinds] = useState<Kind[] | undefined>()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .notificationKinds()
      .then(({ data }) => {
        if (isMounted()) setKinds(data ?? [])
      })
  }, [isMounted])

  async function choose(kind: Kind, channel: string, on: boolean) {
    setError(undefined)
    setPending(`${kind.kind}:${channel}`)
    const { data } = await getApi().chooseNotifications(kind.kind, on, channel)
    if (!isMounted()) return
    setPending(null)
    if (!data) {
      setError(t('notificationSettingsSaveError'))
      return
    }
    // What they get there now is what they chose: a channel they may change isn't forced.
    setKinds((current) =>
      current?.map((each) =>
        each.kind === kind.kind
          ? { ...each, channels: { ...each.channels, [channel]: { ...each.channels[channel], enabled: on } } }
          : each
      )
    )
  }

  const offered = kinds?.filter((kind) => offeredChannels(kind).length > 0)

  return (
    <Screen testID="notification-settings" back>
      <Heading testID="notification-settings-heading">{t('notificationSettingsHeading')}</Heading>
      {offered?.length === 0 && <Text testID="notification-settings-empty">{t('notificationSettingsEmpty')}</Text>}
      {error && <ErrorText testID="notification-settings-error">{error}</ErrorText>}
      {offered?.map((kind) => {
        const channels = offeredChannels(kind)
        // One line per thing staff said, however many channels they said it of.
        const forced = [
          ...new Set(
            channels
              .filter(([, state]) => state.forced)
              .map(([, state]) =>
                state.forced_reason
                  ? t('notificationSettingsForcedBecause', { reason: state.forced_reason })
                  : t('notificationSettingsForced')
              )
          ),
        ]
        return (
          <View key={kind.kind} testID={`kind-${kind.kind}`} style={styles.kind}>
            <Text testID={`kind-label-${kind.kind}`}>{kind.label ?? kind.kind}</Text>
            {kind.description ? <Text testID={`kind-description-${kind.kind}`}>{kind.description}</Text> : null}
            {forced.map((said) => (
              <Text key={said} testID={`kind-forced-${kind.kind}`}>
                {said}
              </Text>
            ))}
            {channels.map(([channel, state]) => (
              <ListRow key={channel} testID={`kind-${kind.kind}-${channel}-row`}>
                <Text>{channelLabel(channel, t)}</Text>
                <Switch
                  testID={`kind-${kind.kind}-${channel}`}
                  accessibilityLabel={`${kind.label ?? kind.kind}: ${channelLabel(channel, t)}`}
                  value={state.enabled}
                  disabled={state.forced || pending === `${kind.kind}:${channel}`}
                  onValueChange={(on) => choose(kind, channel, on)}
                />
              </ListRow>
            ))}
          </View>
        )
      })}
    </Screen>
  )
}

const styles = StyleSheet.create({
  kind: { gap: 4 },
})
