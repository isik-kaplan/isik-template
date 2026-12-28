{% if cookiecutter.legal_documents != "excluded" -%}
import {
  BirthDateField,
  Button,
  ErrorText,
  Heading,
  LegalConsentNotice,
  NameFields,
  Screen,
  Text,
  TextField,
} from '@/components'
{%- else -%}
import { BirthDateField, Button, ErrorText, Heading, NameFields, Screen, Text, TextField } from '@/components'
{%- endif %}

import { useTranslation } from '@/lib/i18n'
import { offeredNames } from '@/lib/names'
import { PHONE } from '@/lib/phoneOption'
import { useCompleteSignup } from '@/lib/useCompleteSignup'

export default function CompleteSignup() {
  const { t } = useTranslation()
  const { age, email, names, setNames, phone, setPhone, password, setPassword, error, submitting, submit } =
    useCompleteSignup()

  if (email === undefined) return null

  return (
    <Screen testID="complete-signup-form">
      <Heading testID="complete-signup-heading">{t('completeSignupHeading')}</Heading>
      <Text testID="complete-signup-email">{email}</Text>
      <NameFields
        shown={offeredNames()}
        values={names}
        onChange={(name, value) => setNames((current) => ({ ...current, [name]: value }))}
      />
      {PHONE !== 'none' && (
        <TextField
          testID="phone-input"
          placeholder={PHONE === 'required' ? t('phonePlaceholder') : t('phoneOptionalPlaceholder')}
          keyboardType="phone-pad"
          autoComplete="tel"
          value={phone}
          onChangeText={setPhone}
        />
      )}
      {age.asked && <BirthDateField onChange={age.setBirthDate} />}
      <TextField
        testID="password-input"
        placeholder={t('passwordPlaceholder')}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {error && <ErrorText testID="complete-signup-error">{error}</ErrorText>}
      <Button
        testID="complete-signup-submit"
        labelTestID="complete-signup-submit-label"
        disabled={submitting}
        onPress={() => submit(email)}
        label={submitting ? t('completeSignupSubmitting') : t('completeSignupSubmit')}
      />
{% if cookiecutter.legal_documents != "excluded" %}      <LegalConsentNotice />
{% endif %}    </Screen>
  )
}
