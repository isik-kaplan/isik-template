import { ApplicationFields, Button, ErrorText, Heading, IssuedSecret, Screen, Text, TextButton } from '@/components'

import { DEVICE_GRANT, REDIRECT_GRANT, grantLabel } from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'
import { useRegisterApplication } from '@/lib/useRegisterApplication'

/** Registering an application, and then the secret it was issued: shown here, once, before going on to it. */
export default function RegisterApplication() {
  const { t } = useTranslation()
  const { form, change, scopes, issued, error, busy, register, open } = useRegisterApplication()

  if (issued)
    return (
      <Screen testID="application-registered">
        <IssuedSecret clientId={issued.clientId} secret={issued.secret} />
        <Button
          testID="application-secret-copied"
          label={t('applicationSecretCopied')}
          onPress={() => open(issued.id)}
        />
      </Screen>
    )

  return (
    <Screen testID="register-application" back>
      <Heading testID="register-application-heading">{t('registerApplication')}</Heading>
      <Text>{t('registerApplicationHint')}</Text>
      <Text>{t('applicationGrantLabel')}</Text>
      {[REDIRECT_GRANT, DEVICE_GRANT].map((grant) => (
        <TextButton
          key={grant}
          testID={grant === DEVICE_GRANT ? 'application-grant-device' : 'application-grant-redirect'}
          label={grantLabel(grant, t)}
          selected={form.grant === grant}
          onPress={() => change({ grant })}
        />
      ))}
      {form.grant === DEVICE_GRANT ? (
        <Text testID="application-device-hint" muted>
          {t('applicationDeviceHint')}
        </Text>
      ) : (
        <>
          <Text>{t('applicationTypeLabel')}</Text>
          <TextButton
            testID="application-type-confidential"
            label={t('applicationTypeConfidential')}
            selected={form.clientType === 'confidential'}
            onPress={() => change({ clientType: 'confidential' })}
          />
          <TextButton
            testID="application-type-public"
            label={t('applicationTypePublic')}
            selected={form.clientType === 'public'}
            onPress={() => change({ clientType: 'public' })}
          />
        </>
      )}
      <ApplicationFields form={form} grant={form.grant} scopes={scopes} onChange={change} />
      {error && <ErrorText testID="register-application-error">{error}</ErrorText>}
      <Button
        testID="register-application-submit"
        label={t('registerApplicationSubmit')}
        disabled={busy}
        onPress={register}
      />
    </Screen>
  )
}
