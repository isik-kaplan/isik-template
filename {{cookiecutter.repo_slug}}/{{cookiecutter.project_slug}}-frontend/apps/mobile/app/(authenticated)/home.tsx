import { Button, ErrorText, Heading, Screen, Text, TextButton } from '@/components'

import { AGE_ROUTE, DUE_NOW } from '@/lib/age'
import { useTranslation } from '@/lib/i18n'
import { formatDay } from '@/lib/secondFactor'
import { SECOND_FACTOR_ROUTE } from '@/lib/session'
import { useHome } from '@/lib/useHome'

import { router } from 'expo-router'

export default function Home() {
  const { t, i18n } = useTranslation()
  const { user, from{% if cookiecutter.offline != "excluded" %}, copy{% endif %}, notTried, tryEmailAgain, logout } = useHome()
  const email = user?.email

  return (
    <Screen testID="home-container">
      <Heading testID="home-heading">{email ? t('homeHeadingWithEmail', { email }) : t('homeHeading')}</Heading>
      {user?.age_due && user.age_due !== DUE_NOW && (
        <>
          <Text testID="home-age-notice">{t('homeAgeNotice', { date: formatDay(user.age_due, i18n.language) })}</Text>
          <TextButton testID="home-age-link" label={t('homeAgeLink')} onPress={() => router.push(AGE_ROUTE)} />
        </>
      )}
      {user?.email_refused && (
        <>
          <Text testID="home-email-notice">{t('homeEmailRefused', { email })}</Text>
          <TextButton
            testID="home-email-change"
            label={t('homeEmailChange')}
            onPress={() => router.push('/profile/emails')}
          />
          <TextButton testID="home-email-again" label={t('homeEmailTryAgain')} onPress={tryEmailAgain} />
          {notTried && <ErrorText testID="home-email-error">{t('homeEmailError')}</ErrorText>}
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
