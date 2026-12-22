import { useEffect, useState } from 'react'

import { Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { getApi } from '@/lib/api'
import { changedFields, historyActionLabels, historyFieldLabels } from '@/lib/history'
import { useTranslation } from '@/lib/i18n'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import { StyleSheet, View } from 'react-native'

type Event = ApiType<'UserHistory'>

/** What was done to this account and when, newest first, a page at a time. */
export default function ProfileHistory() {
  const { t, i18n } = useTranslation()
  const [events, setEvents] = useState<Event[]>([])
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void (async () => {
      const { data: me } = await api.me()
      // Past the last page DRF answers 404, which reads as nothing more rather than a crash.
      const { data } = me ? await api.userHistory(me.id, { page }) : { data: undefined }
      if (!isMounted()) return
      setEvents((shown) => [...shown, ...(data?.results ?? [])])
      setMore(Boolean(data && page < data.total_pages))
      setLoaded(true)
    })()
  }, [page, isMounted])

  const actions = historyActionLabels(t)
  const fields = historyFieldLabels(t)
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })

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
