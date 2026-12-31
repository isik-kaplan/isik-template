{% if cookiecutter.social_login == "excluded" -%}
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
{% else -%}
import { BirthDateField, Button, ErrorText, Heading, NameFields, Screen, Text, TextField } from '@/components'
{% endif -%}
{% if cookiecutter.invitations != "excluded" -%}
import { InvitedAsNotice } from '@/components/InvitedAsNotice'
{% endif %}
import { useTranslation } from '@/lib/i18n'
import { offeredNames } from '@/lib/names'
import { PHONE } from '@/lib/phoneOption'
import { useSignup } from '@/lib/useSignup'

import { Link } from 'expo-router'

export default function Signup() {
  const { t } = useTranslation()
  const {
    signupOpen,
    age,
{%- if cookiecutter.invitations != "excluded" %}
    invited,
{%- endif %}
    names,
    setNames,
    email,
    setEmail,
    phone,
    setPhone,
    password,
    setPassword,
    error,
{%- if cookiecutter.social_login != "excluded" %}
    setError,
{%- endif %}
    submitting,
    verifying,
    submit,
  } = useSignup()

  if (!signupOpen) {
    return (
      <Screen testID="signup-closed">
        <Heading testID="signup-heading">{t('signupHeading')}</Heading>
        <Text testID="signup-closed-message">{t('signupClosedMessage')}</Text>
        <Link href="/login" testID="login-link">
          <Text>{t('backToLoginLink')}</Text>
        </Link>
      </Screen>
    )
  }

  if (verifying) {
    return (
      <Screen testID="signup-verify-email">
        <Heading testID="signup-heading">{t('signupVerifyEmailHeading')}</Heading>
        <Text testID="signup-verify-email-message">{t('signupVerifyEmailMessage', { email })}</Text>
        <Link href="/login" testID="login-link">
          <Text>{t('backToLoginLink')}</Text>
        </Link>
      </Screen>
    )
  }

  return (
    <Screen testID="signup-form">
      <Heading testID="signup-heading">{t('signupHeading')}</Heading>
{%- if cookiecutter.invitations != "excluded" %}
      {invited && <InvitedAsNotice invited={invited} />}
{%- endif %}
      <>
        <NameFields
          shown={offeredNames()}
          values={names}
          onChange={(name, value) => setNames((current) => ({ ...current, [name]: value }))}
        />
        <TextField
          testID="email-input"
          placeholder={t('emailPlaceholder')}
          autoCapitalize="none"
          keyboardType="email-address"
{%- if cookiecutter.invitations != "excluded" %}
          editable={!invited}
{%- endif %}
          value={email}
          onChangeText={setEmail}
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
      </>
      {error && <ErrorText testID="signup-error">{error}</ErrorText>}
      <Button
        testID="signup-submit"
        labelTestID="signup-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('signupSubmitting') : t('signupSubmit')}
      />
{% if cookiecutter.legal_documents != "excluded" %}      <LegalConsentNotice />
{% endif %}      <Link href="/login" testID="login-link">
        <Text>{t('signupLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
{%- else -%}
{% if cookiecutter.legal_documents != "excluded" -%}
import {
  BirthDateField,
  Button,
  ErrorText,
  Heading,
  LegalConsentNotice,
  NameFields,
  Screen,
  SocialLoginButtons,
  Text,
  TextField,
} from '@/components'
{% else -%}
import {
  BirthDateField,
  Button,
  ErrorText,
  Heading,
  NameFields,
  Screen,
  SocialLoginButtons,
  Text,
  TextField,
} from '@/components'
{% endif -%}
{% if cookiecutter.invitations != "excluded" -%}
import { InvitedAsNotice } from '@/components/InvitedAsNotice'
{% endif %}
import { useTranslation } from '@/lib/i18n'
import { offeredNames } from '@/lib/names'
import { PHONE } from '@/lib/phoneOption'
import { passwordsSignIn } from '@/lib/socialProviders'
import { useSignup } from '@/lib/useSignup'

import { Link } from 'expo-router'

export default function Signup() {
  const { t } = useTranslation()
  const {
    signupOpen,
    age,
{%- if cookiecutter.invitations != "excluded" %}
    invited,
{%- endif %}
    names,
    setNames,
    email,
    setEmail,
    phone,
    setPhone,
    password,
    setPassword,
    error,
    setError,
    submitting,
    verifying,
    submit,
  } = useSignup()

  if (!signupOpen) {
    return (
      <Screen testID="signup-closed">
        <Heading testID="signup-heading">{t('signupHeading')}</Heading>
        <Text testID="signup-closed-message">{t('signupClosedMessage')}</Text>
        <Link href="/login" testID="login-link">
          <Text>{t('backToLoginLink')}</Text>
        </Link>
      </Screen>
    )
  }

  if (verifying) {
    return (
      <Screen testID="signup-verify-email">
        <Heading testID="signup-heading">{t('signupVerifyEmailHeading')}</Heading>
        <Text testID="signup-verify-email-message">{t('signupVerifyEmailMessage', { email })}</Text>
        <Link href="/login" testID="login-link">
          <Text>{t('backToLoginLink')}</Text>
        </Link>
      </Screen>
    )
  }

  return (
    <Screen testID="signup-form">
      <Heading testID="signup-heading">{t('signupHeading')}</Heading>
{%- if cookiecutter.invitations != "excluded" %}
      {invited && <InvitedAsNotice invited={invited} />}
{%- endif %}
      {passwordsSignIn() && (
        <>
          <NameFields
            shown={offeredNames()}
            values={names}
            onChange={(name, value) => setNames((current) => ({ ...current, [name]: value }))}
          />
          <TextField
            testID="email-input"
            placeholder={t('emailPlaceholder')}
            autoCapitalize="none"
            keyboardType="email-address"
{%- if cookiecutter.invitations != "excluded" %}
            editable={!invited}
{%- endif %}
            value={email}
            onChangeText={setEmail}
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
        </>
      )}
      {error && <ErrorText testID="signup-error">{error}</ErrorText>}
      {passwordsSignIn() && (
        <Button
          testID="signup-submit"
          labelTestID="signup-submit-label"
          disabled={submitting}
          onPress={submit}
          label={submitting ? t('signupSubmitting') : t('signupSubmit')}
        />
      )}
      <SocialLoginButtons onError={setError} />
{% if cookiecutter.legal_documents != "excluded" %}      <LegalConsentNotice />
{% endif %}      <Link href="/login" testID="login-link">
        <Text>{t('signupLoginLink')}</Text>
      </Link>
    </Screen>
  )
}
{%- endif %}
