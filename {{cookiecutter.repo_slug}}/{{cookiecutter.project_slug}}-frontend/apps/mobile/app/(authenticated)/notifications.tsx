import { useEffect, useState } from 'react'

import { Button, Heading, ListRow, Screen, Text{% if cookiecutter.offline != "excluded" %}, WaitingNote{% endif %} } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
{%- if cookiecutter.offline != "excluded" %}
import { hadNoAnswer } from '@/lib/offline'
import { useOnDevice } from '@/lib/useOnDevice'
{%- endif %}

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import { Pressable } from 'react-native'

type Item = components['schemas']['InboxItem']
{%- if cookiecutter.offline != "excluded" %}

// The screen draws every row it has at once, and a copy may hold years of them.
const NEWEST = { index: ['created_at'], reverse: true, limit: 100 }
const readNow = () => ({ read_at: new Date().toISOString() })
{%- endif %}

export default function Notifications() {
  const { t } = useTranslation()
  const [items, setItems] = useState<Item[]>([])
  const [loaded, setLoaded] = useState(false)
  const isMounted = useIsMounted()
{%- if cookiecutter.offline != "excluded" %}
  const { leads, lead, data, waiting, change } = useOnDevice('inbox', (copy) => copy.query('inbox', NEWEST))
{%- endif %}

  useEffect(() => {
    getApi()
      .notifications()
      .then(({ data{% if cookiecutter.offline != "excluded" %}, response{% endif %} }) => {
        if (!isMounted()) return
{%- if cookiecutter.offline != "excluded" %}
        if (hadNoAnswer(response)) lead(true)
{%- endif %}
        setItems(data?.results ?? [])
        setLoaded(true)
      })
  }, [isMounted{% if cookiecutter.offline != "excluded" %}, lead{% endif %}])

  async function read(id: string) {
{%- if cookiecutter.offline != "excluded" %}
    if (leads) {
      await change(id, readNow())
      return
    }
    const { data: marked, response } = await getApi().markNotificationRead(id)
    if (marked) setItems((current) => current.map((item) => (item.id === id ? marked : item)))
    else if (hadNoAnswer(response)) await change(id, readNow())
{%- else %}
    const { data } = await getApi().markNotificationRead(id)
    if (data) setItems((current) => current.map((item) => (item.id === id ? data : item)))
{%- endif %}
  }

  async function readAll() {
{%- if cookiecutter.offline != "excluded" %}
    if (leads || hadNoAnswer((await getApi().markAllNotificationsRead()).response)) {
      for (const { id } of unread) await change(id, readNow())
      return
    }
    const { data: relisted } = await getApi().notifications()
    if (relisted) setItems(relisted.results)
{%- else %}
    await getApi().markAllNotificationsRead()
    const { data } = await getApi().notifications()
    if (data) setItems(data.results)
{%- endif %}
  }

{%- if cookiecutter.offline != "excluded" %}
  // Undefined while the first answer, or the first read of the copy, is awaited.
  const answered = loaded ? items : undefined
  const shown = leads ? data : answered
  const unread = (shown ?? []).filter((item) => !item.read_at)
{%- else %}
  const unread = items.some((item) => !item.read_at)
{%- endif %}

  return (
    <Screen testID="notifications" back>
      <Heading testID="notifications-heading">{t('notificationsHeading')}</Heading>
{%- if cookiecutter.offline != "excluded" %}
      {shown?.length === 0 && (
{%- else %}
      {loaded && items.length === 0 && (
{%- endif %}
        <Text testID="notifications-empty" muted>
          {t('notificationsEmpty')}
        </Text>
      )}
{%- if cookiecutter.offline != "excluded" %}
      {shown?.map((item) => (
{%- else %}
      {items.map((item) => (
{%- endif %}
        <ListRow key={item.id} testID={`notification-${item.id}`}>
          <Pressable testID={`notification-read-${item.id}`} disabled={!!item.read_at} onPress={() => read(item.id)}>
            <Text testID={`notification-message-${item.id}`}>{item.message ?? item.kind}</Text>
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
{%- if cookiecutter.offline != "excluded" %}
      {unread.length > 0 && (
{%- else %}
      {unread && (
{%- endif %}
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
