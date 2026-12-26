import { useEffect, useState } from 'react'

import { Button, Heading, Screen, Text, TextButton } from '@/components'

import { AGE_ROUTE, DUE_NOW } from '@/lib/age'
import { useTranslation } from '@/lib/i18n'
{%- if cookiecutter.offline != "excluded" %}
import { forgetCopy, maySignOut, useDeviceCopy } from '@/lib/offline'
{%- endif %}
import { forgetPush } from '@/lib/push'
import { formatDay, mustEnroll, requiredFrom, useSecondFactor } from '@/lib/secondFactor'
import { SECOND_FACTOR_ROUTE, getAuthApi } from '@/lib/session'

{% if cookiecutter.offline != "excluded" -%}
import { useSyncStatus } from '@isikk/core/sync/react'
{% endif -%}
import { router } from 'expo-router'

export default function Home() {
  const { t, i18n } = useTranslation()
  const [user, setUser] = useState<{ email: string; age_due?: string } | undefined>()
  const email = user?.email

  useEffect(() => {
    getAuthApi()
      .session()
      .then(({ data }) => setUser(data?.data.user))
  }, [])

  const secondFactor = useSecondFactor()
  const from = requiredFrom(secondFactor)
  useEffect(() => {
    // Nothing past setup answers them, so they go straight there rather than meet refusals.
    if (mustEnroll(secondFactor)) router.replace(SECOND_FACTOR_ROUTE)
  }, [secondFactor])

{%- if cookiecutter.offline != "excluded" %}
  const copy = useSyncStatus(useDeviceCopy())

{%- endif %}
  async function logout() {
{%- if cookiecutter.offline != "excluded" %}
    if (!(await maySignOut())) return
{%- endif %}
    // While still signed in, which forgetting the phone needs. Kept when it can't be, and moved at the next sign-in.
    await forgetPush().catch(() => undefined)
    await getAuthApi().logout()
{%- if cookiecutter.offline != "excluded" %}
    await forgetCopy().catch(() => undefined)
{%- endif %}
    router.replace('/login')
  }

  return (
    <Screen testID="home-container">
      <Heading testID="home-heading">{email ? t('homeHeadingWithEmail', { email }) : t('homeHeading')}</Heading>
      {user?.age_due && user.age_due !== DUE_NOW && (
        <>
          <Text testID="home-age-notice">{t('homeAgeNotice', { date: formatDay(user.age_due, i18n.language) })}</Text>
          <TextButton testID="home-age-link" label={t('homeAgeLink')} onPress={() => router.push(AGE_ROUTE)} />
        </>
      )}
      {from && (
        <>
          <Text testID="home-two-factor-notice">
            {t('homeTwoFactorNotice', { date: formatDay(from, i18n.language) })}
          </Text>
          <TextButton
            testID="home-two-factor-link"
            label={t('homeTwoFactorLink')}
            onPress={() => router.push(SECOND_FACTOR_ROUTE)}
          />
        </>
      )}
{%- if cookiecutter.offline != "excluded" %}
      {copy !== null && copy.conflicts + copy.dead > 0 && (
        <TextButton
          testID="home-offline-link"
          label={t('homeOfflineLink')}
          onPress={() => router.push('/profile/offline')}
        />
      )}
{%- endif %}
      <Button
        testID="profile-link"
        labelTestID="profile-link-label"
        onPress={() => router.push('/profile')}
        label={t('homeProfileLink')}
      />
      <Button
        testID="notifications-link"
        labelTestID="notifications-link-label"
        onPress={() => router.push('/notifications')}
        label={t('homeNotificationsLink')}
      />
      <Button testID="logout-button" labelTestID="logout-button-label" onPress={logout} label={t('homeLogout')} />
    </Screen>
  )
}
