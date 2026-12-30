import { Feed, Heading, ListFilters, Narrowed, Screen, Text, TextButton } from '@/components'

import { type ActivityPart, activityDetail, activityParts, activityTitle } from '@/lib/activity'
import { useTranslation } from '@/lib/i18n'
import { useHistory } from '@/lib/useHistory'

/** What happened to this account and what hangs off it, newest first, a page at a time. */
export default function ProfileHistory() {
  const { t } = useTranslation()
  const log = useHistory()
  const { counts, parts, narrowed } = log

  const options = Object.entries(activityParts(t))
    .map(([value, label]) => ({ value: value as ActivityPart, label, count: counts?.[value] }))
    // One there is nothing of is not offered, unless it is what the list is narrowed to.
    .filter(({ value }) => !counts || value in counts || parts.includes(value))

  const rows = log.events.map((event) => {
    // Two parts may each have a row numbered the same.
    const id = `${event.part}-${event.event_id}`
    const detail = activityDetail(event, t)
    return {
      id,
      at: event.event_created_at,
      title: activityTitle(event, t),
      more: (
        <>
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
        </>
      ),
    }
  })

  return (
    <Screen testID="profile-history" back top>
      <Heading testID="profile-history-heading">{t('profileHistoryHeading')}</Heading>
      <ListFilters
        testID="profile-history-filters"
        days={log.days}
        onDays={(days) => log.choose({ days })}
        daysWithSome={log.daysWithSome}
        options={options}
        types={parts}
        onTypes={(parts) => log.choose({ parts })}
      />
      {narrowed && <Narrowed testID="profile-history-narrowed" found={log.found} onAll={log.showAll} />}
      {log.loaded && rows.length === 0 && (
        <Text testID="profile-history-empty">{t(narrowed ? 'profileHistoryNoMatches' : 'profileHistoryEmpty')}</Text>
      )}
      <Feed testID="history" rows={rows} open={narrowed} older={log.more} />
      {log.more && <TextButton testID="profile-history-more" label={t('profileHistoryMore')} onPress={log.showMore} />}
    </Screen>
  )
}
