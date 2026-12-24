import { type ApplicationForm, DEVICE_GRANT, type Grant, type Scope } from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'

import { ScopeChoices } from './ScopeChoices'
import { Text } from './Text'
import { TextField } from './TextField'

type ApplicationFieldsProps = {
  form: ApplicationForm
  grant: Grant | undefined
  scopes: Scope[]
  onChange: (changed: Partial<ApplicationForm>) => void
}

/** What its owner says of an application, on registering it and on changing it. */
export function ApplicationFields({ form, grant, scopes, onChange }: ApplicationFieldsProps) {
  const { t } = useTranslation()
  return (
    <>
      <Text>{t('applicationNameLabel')}</Text>
      <TextField
        testID="application-name"
        accessibilityLabel={t('applicationNameLabel')}
        value={form.name}
        onChangeText={(name) => onChange({ name })}
      />
      <Text>{t('applicationDescriptionLabel')}</Text>
      <TextField
        testID="application-description"
        accessibilityLabel={t('applicationDescriptionLabel')}
        multiline
        value={form.description}
        onChangeText={(description) => onChange({ description })}
      />
      {/* A device is sent back nowhere. */}
      {grant !== DEVICE_GRANT && (
        <>
          <Text>{t('applicationRedirectUrisLabel')}</Text>
          <TextField
            testID="application-redirect-uris"
            accessibilityLabel={t('applicationRedirectUrisLabel')}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            value={form.redirectUris}
            onChangeText={(redirectUris) => onChange({ redirectUris })}
          />
        </>
      )}
      <ScopeChoices scopes={scopes} value={form.scopes} onChange={(chosen) => onChange({ scopes: chosen })} />
    </>
  )
}
