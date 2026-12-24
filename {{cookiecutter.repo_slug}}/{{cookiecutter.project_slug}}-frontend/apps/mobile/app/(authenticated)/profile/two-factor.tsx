import { Button, ErrorText, Heading, Screen, Text, TextButton, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { type SecondFactor, formatDay } from '@/lib/secondFactor'
import { useTotpSetup } from '@/lib/useTotpSetup'
import { useTwoFactorSettings } from '@/lib/useTwoFactorSettings'

import { Link } from 'expo-router'

export default function ProfileTwoFactor() {
  const { t } = useTranslation()
  const { secondFactor, offersTotp, offersPasskeys, mustOfferLogout, logout, openWebsite } = useTwoFactorSettings()

  return (
    <Screen testID="profile-two-factor" back>
      <Heading testID="profile-two-factor-heading">{t('profileTwoFactorHeading')}</Heading>
      <Requirement secondFactor={secondFactor} />
      {offersTotp && <Totp />}
      {offersPasskeys ? (
        <Link href="/profile/passkeys" testID="profile-two-factor-passkeys-link">
          <Text>{t('profilePasskeysLink')}</Text>
        </Link>
      ) : (
        <>
          <Text testID="profile-two-factor-web-note" muted>
            {t('profileTwoFactorWebNote')}
          </Text>
          <TextButton testID="profile-two-factor-web-link" label={t('profileTwoFactorWebLink')} onPress={openWebsite} />
        </>
      )}
      {mustOfferLogout && (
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

function Totp() {
  const { t } = useTranslation()
  const totp = useTotpSetup()
  const { setup, codes, left } = totp

  if (totp.loadError) return <ErrorText testID="profile-two-factor-load-error">{totp.loadError}</ErrorText>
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
            onPress={totp.showCodes}
          />
        )}
        {totp.changeError && <ErrorText testID="profile-two-factor-change-error">{totp.changeError}</ErrorText>}
        <TextButton
          testID="profile-two-factor-regenerate"
          label={t('profileTwoFactorRegenerate')}
          disabled={totp.changing}
          onPress={totp.regenerate}
        />
        <TextButton
          testID="profile-two-factor-deactivate"
          label={t('profileTwoFactorDeactivate')}
          disabled={totp.changing}
          onPress={totp.deactivate}
        />
        {totp.justEnrolled && (
          <Button testID="profile-two-factor-continue" label={t('profileTwoFactorContinue')} onPress={totp.goHome} />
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
      <TextButton testID="profile-two-factor-open-app" label={t('profileTwoFactorOpenApp')} onPress={setup.openApp} />
      <TextField
        testID="profile-two-factor-code"
        placeholder={t('profileTwoFactorCodePlaceholder')}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        value={totp.code}
        onChangeText={totp.setCode}
      />
      {totp.error && <ErrorText testID="profile-two-factor-error">{totp.error}</ErrorText>}
      <Button
        testID="profile-two-factor-activate"
        disabled={totp.submitting}
        onPress={totp.activate}
        label={totp.submitting ? t('profileTwoFactorActivating') : t('profileTwoFactorActivate')}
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
