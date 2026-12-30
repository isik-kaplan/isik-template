import { Button, Feed, Heading, ListFilters, Narrowed, Screen, Text, TextButton{% if cookiecutter.offline != "excluded" %}, WaitingNote{% endif %} } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { type Topic, inboxTopics } from '@/lib/inboxTopics'
import { noticeStep } from '@/lib/noticeStep'
import { useInbox } from '@/lib/useInbox'
import { look, useTheme } from '@/theme'

import { Link } from 'expo-router'

export default function Notifications() {
  const { t } = useTranslation()
  const theme = useTheme()
  const inbox = useInbox()
  const { shown, counts, types, days, narrowed } = inbox

  const options = Object.entries(inboxTopics(t))
    .map(([value, label]) => ({ value: value as Topic, label, count: counts?.[value] }))
    // One there is nothing of is not offered, unless it is what the list is narrowed to.
    .filter(({ value }) => !counts || value in counts || types.includes(value))

  const rows = shown?.map((item) => {
    const said = item.message ?? item.kind
    const step = noticeStep(item, t)
    const read = item.read_at ? undefined : () => void inbox.read(item.id)
    return {
      id: item.id,
      at: item.created_at,
      title: item.title ?? said,
      isNew: !item.read_at,
      onPress: read,
      more: (
        <>
          {item.title && (
            <Text testID={`notification-message-${item.id}`} muted>
              {said}
            </Text>
          )}
          {step && (
            <Link testID={`notification-step-${item.id}`} href={step.href} onPress={read} style={look.feedStep(theme)}>
              {step.label}
            </Link>
          )}
        </>
      ),
{%- if cookiecutter.offline != "excluded" %}
      note: (
        <WaitingNote
          testID={`notification-waiting-${item.id}`}
          entries={inbox.waiting.filter(({ id }) => id === item.id)}
        />
      ),
{%- endif %}
    }
  })

  return (
    <Screen testID="notifications" back top>
      <Heading testID="notifications-heading">{t('notificationsHeading')}</Heading>
      <ListFilters
        testID="notifications-filters"
        days={days}
        onDays={(days) => inbox.choose({ days })}
        daysWithSome={inbox.daysWithSome}
        options={options}
        types={types}
        onTypes={(types) => inbox.choose({ types })}
      />
      {narrowed && <Narrowed testID="notifications-narrowed" found={inbox.found} onAll={inbox.showAll} />}
      {rows?.length === 0 && (
        <Text testID="notifications-empty" muted>
          {t(narrowed ? 'notificationsNoMatches' : 'notificationsEmpty')}
        </Text>
      )}
      {rows && <Feed testID="notification" rows={rows} open={narrowed} older={inbox.older} />}
      {inbox.older && (
        <TextButton testID="notifications-older" label={t('notificationsOlder')} onPress={inbox.showOlder} />
      )}
      {inbox.unread.length > 0 && (
        <Button
          testID="notifications-read-all"
          labelTestID="notifications-read-all-label"
          onPress={inbox.readAll}
          label={t('notificationsMarkAllRead')}
        />
      )}
    </Screen>
  )
}
