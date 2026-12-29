import { Heading, ListRow, Screen, Text, TextButton, TypeFilter } from '@/components'

import { type ActivityPart, activityDetail, activityParts, activityTitle } from '@/lib/activity'
import { useTranslation } from '@/lib/i18n'
import { useHistory } from '@/lib/useHistory'

import { StyleSheet, View } from 'react-native'

/** What happened to this account and what hangs off it, newest first, a page at a time. */
export default function ProfileHistory() {
  const { t } = useTranslation()
  const { when, events, more, showMore, loaded, parts, choose } = useHistory()
  return (
    <Screen testID="profile-history" back>
      <Heading testID="profile-history-heading">{t('profileHistoryHeading')}</Heading>
      <TypeFilter
        testID="profile-history-types"
        options={Object.entries(activityParts(t)).map(([value, label]) => ({ value: value as ActivityPart, label }))}
        value={parts}
        onChange={choose}
      />
      {loaded && events.length === 0 && (
        <Text testID="profile-history-empty">
          {t(parts.length > 0 ? 'profileHistoryNoMatches' : 'profileHistoryEmpty')}
        </Text>
      )}
      {events.map((event) => {
        // Two parts may each have a row numbered the same.
        const id = `${event.part}-${event.event_id}`
        const detail = activityDetail(event, t)
        return (
          <ListRow key={id} testID={`history-${id}`}>
            <View testID={`history-details-${id}`} style={styles.event}>
              <Text testID={`history-title-${id}`}>{activityTitle(event, t)}</Text>
              {detail && (
                <Text testID={`history-about-${id}`} muted>
                  {detail}
                </Text>
              )}
{%- if cookiecutter.impersonation != "excluded" %}
              {event.support_by && (
                <Text testID={`history-support-${id}`} muted>
                  {t('profileHistoryBySupport', { name: event.support_by })}
                </Text>
              )}
{%- endif %}
              <Text testID={`history-when-${id}`} muted>
                {when.format(new Date(event.event_created_at))}
              </Text>
            </View>
          </ListRow>
        )
      })}
      {more && <TextButton testID="profile-history-more" label={t('profileHistoryMore')} onPress={showMore} />}
    </Screen>
  )
}

const styles = StyleSheet.create({
  event: { flex: 1, gap: 2 },
})
