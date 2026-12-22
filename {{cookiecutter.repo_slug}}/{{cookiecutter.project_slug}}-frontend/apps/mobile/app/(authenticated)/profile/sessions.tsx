import { useEffect, useState } from 'react'

import { Button, Heading, ListRow, Screen, Text, TextButton } from '@/components'

{% if cookiecutter.impersonation != "excluded" -%}
import { getApi } from '@/lib/api'
{% endif -%}
import { formatUserAgent } from '@/lib/formatUserAgent'
import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'

{% if cookiecutter.impersonation != "excluded" -%}
import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

{% endif -%}
import { toDate } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'
import { StyleSheet, View } from 'react-native'

type Session = { id: number; ip: string; is_current: boolean; user_agent: string; created_at: number }

/** Where this person is signed in, each by its device and since when, and every time support signed in as them. */
export default function ProfileSessions() {
  const { t, i18n } = useTranslation()
  const [sessions, setSessions] = useState<Session[]>([])
{%- if cookiecutter.impersonation != "excluded" %}
  const [support, setSupport] = useState<ApiType<'SupportSession'>[]>([])
{%- endif %}
  const [pending, setPending] = useState<number[] | null>(null)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .sessions()
      .then(({ data }) => {
        if (isMounted()) setSessions(data?.data ?? [])
      })
{%- if cookiecutter.impersonation != "excluded" %}
    getApi()
      .supportSessions()
      .then(({ data }) => {
        if (isMounted()) setSupport(data ?? [])
      })
{%- endif %}
  }, [isMounted])

  const others = sessions.filter((session) => !session.is_current)

  async function revoke(ids: number[]) {
    setPending(ids)
    const { data } = await getAuthApi().endSessions(ids)
    setPending(null)
    if (data) setSessions(data.data)
  }

  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
{%- if cookiecutter.impersonation != "excluded" %}
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  // The sessions support is signed in as them in, marked in the list with who.
  const supportBy = new Map(support.map((each) => [each.session, each.impersonator_label]))
{%- endif %}

  return (
    <Screen testID="profile-sessions" back>
      <Heading testID="profile-sessions-heading">{t('profileSessionsHeading')}</Heading>
      {sessions.map((session) => {
        const isPending = pending?.includes(session.id) ?? false
        return (
          <ListRow key={session.id} testID={`session-row-${session.id}`}>
            <View testID={`session-details-${session.id}`} style={styles.session}>
              <Text testID={`session-label-${session.id}`}>
                {formatUserAgent(session.user_agent).name ?? t('profileSessionsUnknownDevice')}
                {session.is_current ? t('profileSessionsThisDeviceSuffix') : ''}
              </Text>
              <Text testID={`session-meta-${session.id}`}>
                {t('profileSessionsMeta', { ip: session.ip, date: day.format(toDate(session.created_at, 'seconds')) })}
              </Text>
{%- if cookiecutter.impersonation != "excluded" %}
              {supportBy.has(session.id) && (
                <Text testID={`session-support-${session.id}`}>
                  {t('profileSessionsSupportBy', { name: supportBy.get(session.id) })}
                </Text>
              )}
{%- endif %}
            </View>
            {!session.is_current && (
              <TextButton
                testID={`revoke-session-${session.id}`}
                disabled={isPending}
                label={isPending ? t('profileSessionsRevoking') : t('profileSessionsRevoke')}
                onPress={() => revoke([session.id])}
              />
            )}
          </ListRow>
        )
      })}
      {others.length > 0 && (
        <Button
          testID="revoke-other-sessions"
          labelTestID="revoke-other-sessions-label"
          disabled={pending !== null}
          onPress={() => revoke(others.map((session) => session.id))}
          label={t('profileSessionsRevokeOthers')}
        />
      )}
{%- if cookiecutter.impersonation != "excluded" %}
      {support.length > 0 && (
        <>
          <Heading testID="support-sessions-heading">{t('supportSessionsHeading')}</Heading>
          <Text>{t('supportSessionsHint')}</Text>
          {support.map((each) => (
            <ListRow key={each.id} testID={`support-session-${each.id}`}>
              <View style={styles.session}>
                <Text>{each.impersonator_label}</Text>
                <Text testID={`support-session-${each.id}-when`}>
                  {each.ended_at
                    ? t('supportSessionsEnded', {
                        started: when.format(new Date(each.created_at)),
                        ended: when.format(new Date(each.ended_at)),
                      })
                    : t('supportSessionsOngoing', { started: when.format(new Date(each.created_at)) })}
                </Text>
              </View>
            </ListRow>
          ))}
        </>
      )}
{%- endif %}
    </Screen>
  )
}

const styles = StyleSheet.create({
  session: { flex: 1, gap: 2 },
})
