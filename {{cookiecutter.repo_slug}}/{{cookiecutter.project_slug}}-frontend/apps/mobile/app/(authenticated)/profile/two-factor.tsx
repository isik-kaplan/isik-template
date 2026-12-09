import { useEffect, useState } from 'react'

import { Button, ErrorText, Heading, Screen, Text, TextButton, TextField } from '@/components'

import { webOrigin } from '@/lib/config'
import { useTranslation } from '@/lib/i18n'
import { forgetPush } from '@/lib/push'
import { type SecondFactor, formatDay, mustEnroll, useSecondFactor, useTotpSupported } from '@/lib/secondFactor'
import { PROVE_ROUTE, getAuthApi, markSecondFactorSetup } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, needsReauthentication } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'
import { Linking } from 'react-native'

export default function ProfileTwoFactor() {
  const { t } = useTranslation()
  const secondFactor = useSecondFactor()
  const supported = useTotpSupported()

  useEffect(() => {
    markSecondFactorSetup(true)
    return () => markSecondFactorSetup(false)
  }, [])

  async function logout() {
    await forgetPush().catch(() => undefined)
    await getAuthApi().logout()
    router.replace('/login')
  }

  return (
    <Screen testID="profile-two-factor" back>
      <Heading testID="profile-two-factor-heading">{t('profileTwoFactorHeading')}</Heading>
      <Requirement secondFactor={secondFactor} />
      {supported && <Totp />}
      <Text testID="profile-two-factor-web-note" muted>
        {t('profileTwoFactorWebNote')}
      </Text>
      <TextButton
        testID="profile-two-factor-web-link"
        label={t('profileTwoFactorWebLink')}
        onPress={() => void Linking.openURL(`${webOrigin()}/profile/two-factor`)}
      />
      {/* Home, where signing out lives, is closed to them until they enroll. */}
      {mustEnroll(secondFactor) && (
        <TextButton testID="profile-two-factor-logout" label={t('homeLogout')} onPress={() => void logout()} />
      )}
    </Screen>
  )
}

function Requirement({ secondFactor }: { secondFactor: SecondFactor | undefined }) {
  const { t, i18n } = useTranslation()
  if (!secondFactor?.required) return null
  const date = secondFactor.required_from
  return (
    <>
      <Text testID="profile-two-factor-required">
        {t(secondFactor.reason === 'policy' ? 'profileTwoFactorRequiredByPolicy' : 'profileTwoFactorRequiredBySetting')}
      </Text>
      <Text testID="profile-two-factor-required-when">
        {date
          ? t('profileTwoFactorRequiredFrom', { date: formatDay(date, i18n.language) })
          : t('profileTwoFactorRequiredNow')}
      </Text>
    </>
  )
}

type Setup = { secret: string; url: string }

function Totp() {
  const { t } = useTranslation()
  // undefined while loading; 'on' once an authenticator app is set up.
  const [setup, setSetup] = useState<Setup | 'on' | undefined>()
  const [loadError, setLoadError] = useState<string | undefined>()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const [enrolled, setEnrolled] = useState(false)
  const [codes, setCodes] = useState<string[] | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .totpStatus()
      .then(({ data, error: response }) => {
        if (!isMounted()) return
        if (data) setSetup('on')
        else if (response && 'meta' in response) setSetup({ secret: response.meta.secret, url: response.meta.totp_url })
        else setLoadError(errorsOf(response)?.[0]?.message ?? '')
      })
  }, [isMounted])

  async function showCodes() {
    const { data } = await getAuthApi().recoveryCodes()
    setCodes(data?.data.unused_codes ?? [])
  }

  async function activate() {
    setSubmitting(true)
    setError(undefined)
    try {
      const { data, error: response, response: http } = await getAuthApi().activateTotp(code.trim())
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data) {
        setSetup('on')
        setEnrolled(true)
        await showCodes()
        return
      }
      // A stale sign-in: once they have proved it is them, prove.tsx comes back here to press again.
      if (needsReauthentication(response)) {
        router.push(PROVE_ROUTE)
        return
      }
      setError(errorsOf(response)?.[0]?.message ?? t('profileTwoFactorCodeError'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError !== undefined) {
    return <ErrorText testID="profile-two-factor-load-error">{loadError || t('profileTwoFactorLoadError')}</ErrorText>
  }
  if (!setup) return null

  if (setup === 'on') {
    return (
      <>
        <Text testID="profile-two-factor-on">{t('profileTwoFactorOn')}</Text>
        {codes ? (
          <RecoveryCodes codes={codes} />
        ) : (
          <TextButton
            testID="profile-two-factor-show-codes"
            label={t('profileTwoFactorShowCodes')}
            onPress={() => void showCodes()}
          />
        )}
        {enrolled && (
          <Button
            testID="profile-two-factor-continue"
            label={t('profileTwoFactorContinue')}
            onPress={() => router.replace('/(authenticated)/home')}
          />
        )}
      </>
    )
  }

  return (
    <>
      <Text testID="profile-two-factor-off">{t('profileTwoFactorOff')}</Text>
      <Text>{t('profileTwoFactorSecretLabel')}</Text>
      <Text testID="profile-two-factor-secret" selectable>
        {setup.secret}
      </Text>
      <TextButton
        testID="profile-two-factor-open-app"
        label={t('profileTwoFactorOpenApp')}
        onPress={() => void Linking.openURL(setup.url)}
      />
      <TextField
        testID="profile-two-factor-code"
        placeholder={t('profileTwoFactorCodePlaceholder')}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        value={code}
        onChangeText={setCode}
      />
      {error && <ErrorText testID="profile-two-factor-error">{error}</ErrorText>}
      <Button
        testID="profile-two-factor-activate"
        disabled={submitting}
        onPress={activate}
        label={submitting ? t('profileTwoFactorActivating') : t('profileTwoFactorActivate')}
      />
    </>
  )
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const { t } = useTranslation()
  if (codes.length === 0) {
    return <Text testID="profile-two-factor-codes-hidden">{t('profileTwoFactorCodesHidden')}</Text>
  }
  return (
    <>
      <Text>{t('profileTwoFactorCodesLabel')}</Text>
      <Text testID="profile-two-factor-codes" selectable>
        {codes.join('\n')}
      </Text>
    </>
  )
}
