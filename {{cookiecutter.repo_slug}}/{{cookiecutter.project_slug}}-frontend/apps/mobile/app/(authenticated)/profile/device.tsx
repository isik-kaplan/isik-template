import { Button, ErrorText, Heading, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { scopeLabel } from '@/lib/scopes'
import { useDeviceAnswer } from '@/lib/useDeviceAnswer'

import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

/** Letting in a device by the code it shows. Only ever typed: a link that carried the code could be anybody's. */
export default function ConnectDevice() {
  const { t } = useTranslation()
  const { typed, type, ready, device, described, answered, error, busy, find, answer } = useDeviceAnswer()

  if (!device)
    return (
      <Screen testID="device" back>
        <Heading testID="device-heading">{t('deviceHeading')}</Heading>
        <Text>{t('deviceIntro')}</Text>
        <TextField
          testID="device-code"
          accessibilityLabel={t('deviceCodeLabel')}
          placeholder={t('deviceCodeLabel')}
          autoCapitalize="characters"
          autoCorrect={false}
          value={typed}
          onChangeText={type}
        />
        {error && <ErrorText testID="device-error">{error}</ErrorText>}
        <Button testID="device-find" label={t('deviceCodeSubmit')} disabled={busy || !ready} onPress={find} />
      </Screen>
    )

  if (answered)
    return (
      <Screen testID="device-answered" back>
        <Text testID="device-answer">{answered === 'allowed' ? t('deviceAllowed') : t('deviceDenied')}</Text>
      </Screen>
    )

  const application = device.application_name
  return (
    <Screen testID="device-consent" back>
      <Heading testID="device-consent-heading">{t('deviceConsentHeading', { application })}</Heading>
      <Text testID="device-consent-intro">{t('deviceConsentIntro', { application, project: brand.name })}</Text>
      {device.application_description !== '' && (
        <Text testID="device-consent-description">{device.application_description}</Text>
      )}
      {device.scopes.map((scope) => (
        <Text key={scope} testID={`device-scope-${scope}`}>
          {`• ${scopeLabel(scope, t, described)}`}
        </Text>
      ))}
      <Text testID="device-consent-code">{t('deviceConsentCode', { code: device.user_code })}</Text>
      {error && <ErrorText testID="device-error">{error}</ErrorText>}
      <Button
        testID="device-allow"
        label={t('deviceAllow')}
        disabled={busy}
        onPress={() => answer(device.user_code, 'allowed')}
      />
      <Button
        testID="device-deny"
        label={t('deviceDeny')}
        disabled={busy}
        onPress={() => answer(device.user_code, 'denied')}
      />
    </Screen>
  )
}
