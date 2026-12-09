import { useEffect, useState } from 'react'

import { Button, Heading, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { forgetPush } from '@/lib/push'
import { formatDay, mustEnroll, requiredFrom, useSecondFactor } from '@/lib/secondFactor'
import { SECOND_FACTOR_ROUTE, getAuthApi } from '@/lib/session'

import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

export default function Home() {
  const { t, i18n } = useTranslation()
  const [email, setEmail] = useState<string | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .session()
      .then(({ data }) => {
        if (isMounted()) setEmail(data?.data.user.email)
      })
  }, [isMounted])

  const secondFactor = useSecondFactor()
  const from = requiredFrom(secondFactor)
  useEffect(() => {
    // Nothing past setup answers them, so they go straight there rather than meet refusals.
    if (mustEnroll(secondFactor)) router.replace(SECOND_FACTOR_ROUTE)
  }, [secondFactor])

  async function logout() {
    // While still signed in, which forgetting the phone needs. Kept when it can't be, and moved at the next sign-in.
    await forgetPush().catch(() => undefined)
    await getAuthApi().logout()
    router.replace('/login')
  }

  return (
    <Screen testID="home-container">
      <Heading testID="home-heading">{email ? t('homeHeadingWithEmail', { email }) : t('homeHeading')}</Heading>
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
