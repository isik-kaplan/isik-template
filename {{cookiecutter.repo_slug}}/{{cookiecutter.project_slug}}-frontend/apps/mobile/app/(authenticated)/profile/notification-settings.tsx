import { ErrorText, Heading, ListRow, Screen, Text } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { offeredChannels, useNotificationSettings } from '@/lib/useNotificationSettings'

import type { TFunction } from 'i18next'
import { StyleSheet, Switch, View } from 'react-native'

function channelLabel(channel: string, t: TFunction): string {
  if (channel === 'inbox') return t('notificationSettingsChannelInbox')
  if (channel === 'email') return t('notificationSettingsChannelEmail')
  if (channel === 'push') return t('notificationSettingsChannelPush')
  return channel
}

/** Which notifications this person gets, and where: each kind's channels they may turn off, and those staff decided. */
export default function NotificationSettings() {
  const { t } = useTranslation()
  const { offered, choose, pending, error } = useNotificationSettings()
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
