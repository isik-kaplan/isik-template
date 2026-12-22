import { useCallback, useEffect, useState } from 'react'

import { Button, ErrorText, Heading, Screen, Text, TextButton, TextField } from '@/components'

import { webOrigin } from '@/lib/config'
import { useTranslation } from '@/lib/i18n'
import { passkeysSupported } from '@/lib/passkeys'
import { forgetPush } from '@/lib/push'
import { type SecondFactor, formatDay, mustEnroll, useSecondFactor, useTotpSupported } from '@/lib/secondFactor'
import { getAuthApi, markSecondFactorSetup } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, needsReauthentication } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { Link, router } from 'expo-router'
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
      {/* allauth offers passkeys with the app whenever it offers either; the device may still lack them. */}
      {supported && passkeysSupported() ? (
        <Link href="/profile/passkeys" testID="profile-two-factor-passkeys-link">
          <Text>{t('profilePasskeysLink')}</Text>
        </Link>
      ) : (
        <>
          <Text testID="profile-two-factor-web-note" muted>
            {t('profileTwoFactorWebNote')}
          </Text>
          <TextButton
            testID="profile-two-factor-web-link"
            label={t('profileTwoFactorWebLink')}
            onPress={() => void Linking.openURL(`${webOrigin()}/profile/two-factor`)}
          />
        </>
      )}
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
  // How many recovery codes are left of how many, once read; none while there are none.
  const [left, setLeft] = useState<{ unused: number; total: number } | undefined>()
  const [changing, setChanging] = useState(false)
  const [changeError, setChangeError] = useState<string | undefined>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const { data, error: response } = await getAuthApi().totpStatus()
    if (!isMounted()) return
    if (data) setSetup('on')
    else if (response && 'meta' in response) setSetup({ secret: response.meta.secret, url: response.meta.totp_url })
    else setLoadError(errorsOf(response)?.[0]?.message ?? '')
  }, [isMounted])

  const count = useCallback(async () => {
    const { data } = await getAuthApi().authenticators()
    const recovery = data?.data.find((authenticator) => authenticator.type === 'recovery_codes')
    if (isMounted() && recovery) {
      setLeft({ unused: recovery.unused_code_count as number, total: recovery.total_code_count as number })
    }
  }, [isMounted])

  useEffect(() => {
    void read()
  }, [read])

  useEffect(() => {
    if (setup === 'on') void count()
  }, [setup, count])

  async function showCodes() {
    const { data } = await getAuthApi().recoveryCodes()
    setCodes(data?.data.unused_codes ?? [])
  }

  /** Turns off or remakes what signs them in a second time; a stale sign-in proves it is them first. */
  async function change(act: 'deactivate' | 'regenerate') {
    setChanging(true)
    setChangeError(undefined)
    const api = getAuthApi()
    const { data, error: response } = await (act === 'deactivate'
      ? api.deactivateTotp()
      : api.regenerateRecoveryCodes())
    if (!isMounted()) return
    setChanging(false)
    if (data) {
      if (act === 'regenerate') {
        setCodes((data as { data: { unused_codes: string[] } }).data.unused_codes)
        await count()
        return
      }
      setCodes(undefined)
      setLeft(undefined)
      setSetup(undefined)
      await read()
      return
    }
    // The fetch underneath has already sent them to prove it is them; they press again once back.
    if (needsReauthentication(response)) return
    setChangeError(
      errorsOf(response)?.[0]?.message ??
        t(act === 'deactivate' ? 'profileTwoFactorDeactivateError' : 'profileTwoFactorRegenerateError')
    )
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
      // A stale sign-in: the fetch underneath has already sent them to prove it is them.
      if (needsReauthentication(response)) return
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
        {left && (
          <Text testID="profile-two-factor-codes-left">
            {t('profileTwoFactorCodesLeft', { unused: left.unused, total: left.total })}
          </Text>
        )}
        {codes ? (
          <RecoveryCodes codes={codes} />
        ) : (
          <TextButton
            testID="profile-two-factor-show-codes"
            label={t('profileTwoFactorShowCodes')}
            onPress={() => void showCodes()}
          />
        )}
        {changeError && <ErrorText testID="profile-two-factor-change-error">{changeError}</ErrorText>}
        <TextButton
          testID="profile-two-factor-regenerate"
          label={t('profileTwoFactorRegenerate')}
          disabled={changing}
          onPress={() => void change('regenerate')}
        />
        <TextButton
          testID="profile-two-factor-deactivate"
          label={t('profileTwoFactorDeactivate')}
          disabled={changing}
          onPress={() => void change('deactivate')}
        />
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
