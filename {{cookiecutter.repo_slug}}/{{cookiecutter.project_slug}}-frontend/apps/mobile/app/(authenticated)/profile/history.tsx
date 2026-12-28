import { Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { changedFields } from '@/lib/history'
import { useTranslation } from '@/lib/i18n'
import { useHistory } from '@/lib/useHistory'

import { StyleSheet, View } from 'react-native'

/** What was done to this account and when, newest first, a page at a time. */
export default function ProfileHistory() {
  const { t } = useTranslation()
  const { actions, fields, when, events, page, setPage, more, loaded } = useHistory()
  return (
    <Screen testID="profile-history" back>
      <Heading testID="profile-history-heading">{t('profileHistoryHeading')}</Heading>
      {loaded && events.length === 0 && <Text testID="profile-history-empty">{t('profileHistoryEmpty')}</Text>}
      {events.map((event) => {
        // The API document types `changes` and `action` as plain JSON and string.
        const changed = changedFields(event.changes as Record<string, unknown> | null, fields)
        return (
          <ListRow key={event.event_id} testID={`history-${event.event_id}`}>
            <View testID={`history-details-${event.event_id}`} style={styles.event}>
              <Text testID={`history-action-${event.event_id}`}>{actions[event.action] ?? event.action}</Text>
              <Text testID={`history-when-${event.event_id}`}>{when.format(new Date(event.event_created_at))}</Text>
              {event.action === 'update' && changed.length > 0 && (
                <Text testID={`history-fields-${event.event_id}`}>{changed.join(', ')}</Text>
              )}
{%- if cookiecutter.impersonation != "excluded" %}
              {event.support_by && (
                <Text testID={`history-support-${event.event_id}`}>
                  {t('profileHistoryBySupport', { name: event.support_by })}
                </Text>
              )}
{%- endif %}
            </View>
          </ListRow>
        )
      })}
      {more && (
        <TextButton testID="profile-history-more" label={t('profileHistoryMore')} onPress={() => setPage(page + 1)} />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  event: { flex: 1, gap: 2 },
})
