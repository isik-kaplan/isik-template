import { Button, Heading, ListRow, Screen, Text, TextButton, TypeFilter{% if cookiecutter.offline != "excluded" %}, WaitingNote{% endif %} } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useInbox } from '@/lib/useInbox'

import { Pressable } from 'react-native'

export default function Notifications() {
  const { t } = useTranslation()
  const { shown, unread{% if cookiecutter.offline != "excluded" %}, waiting{% endif %}, read, readAll, older, showOlder, offered, types, choose } = useInbox()

  return (
    <Screen testID="notifications" back>
      <Heading testID="notifications-heading">{t('notificationsHeading')}</Heading>
      {offered.length > 0 && (
        <TypeFilter testID="notifications-types" options={offered} value={types} onChange={choose} />
      )}
      {shown?.length === 0 && (
        <Text testID="notifications-empty" muted>
          {t(types.length > 0 ? 'notificationsNoMatches' : 'notificationsEmpty')}
        </Text>
      )}
      {shown?.map((item) => (
        <ListRow key={item.id} testID={`notification-${item.id}`}>
          <Pressable testID={`notification-read-${item.id}`} disabled={!!item.read_at} onPress={() => read(item.id)}>
            {item.title && <Text testID={`notification-title-${item.id}`}>{item.title}</Text>}
            <Text testID={`notification-message-${item.id}`} muted={!!item.title}>
              {item.message ?? item.kind}
            </Text>
          </Pressable>
          {!item.read_at && (
            <Text testID={`notification-unread-${item.id}`} muted>
              {t('notificationsUnread')}
            </Text>
          )}
{%- if cookiecutter.offline != "excluded" %}
          <WaitingNote
            testID={`notification-waiting-${item.id}`}
            entries={waiting.filter(({ id }) => id === item.id)}
          />
{%- endif %}
        </ListRow>
      ))}
      {older && <TextButton testID="notifications-older" label={t('notificationsOlder')} onPress={showOlder} />}
      {unread.length > 0 && (
        <Button
          testID="notifications-read-all"
          labelTestID="notifications-read-all-label"
          onPress={readAll}
          label={t('notificationsMarkAllRead')}
        />
      )}
    </Screen>
  )
}
