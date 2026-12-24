{% if cookiecutter.social_login == "excluded" -%}
import { useState } from 'react'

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
import { type NameField, offeredNames, offeredValues } from '@/lib/names'
import { phoneOf } from '@/lib/phone'
import { PHONE } from '@/lib/phoneOption'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
import { useSignupAge } from '@/lib/useSignupAge'
import { useSignupOpen } from '@/lib/useSignupOpen'

import { errorsOf, hasPendingVerifyEmail, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { Link, router } from 'expo-router'

export default function Signup() {
  const { t } = useTranslation()
  const signupOpen = useSignupOpen()
  const age = useSignupAge()
  const [names, setNames] = useState<Record<NameField, string>>({ first_name: '', last_name: '', username: '' })
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const [verifying, setVerifying] = useState(false)

  async function submit() {
    if (age.missing) {
      setError(t('birthDateMissing'))
      return
    }
    setSubmitting(true)
    setError(undefined)
    try {
      if (await age.stopped()) return
      const {
        data,
        error: response,
        response: http,
      } = await getAuthApi().signup({ email, ...phoneOf(phone), password, ...offeredValues(names), ...age.sent })
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data?.meta.is_authenticated) {
        router.replace('/(authenticated)/home')
        return
      }
      if (pendingFlow(response, 'verify_phone')) {
        router.push('/verify-phone')
        return
      }
      // Mandatory email verification answers 401 although the account was made.
      if (hasPendingVerifyEmail(response)) {
        setVerifying(true)
        return
      }
      if (await age.turnedAway(response)) return
      const authErrors = errorsOf(response)
      setError(authErrors?.[0]?.message ?? t('signupError'))
    } finally {
      setSubmitting(false)
    }
  }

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
      <InvitedAsNotice />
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
import { useState } from 'react'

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
import { type NameField, offeredNames, offeredValues } from '@/lib/names'
import { phoneOf } from '@/lib/phone'
import { PHONE } from '@/lib/phoneOption'
import { getAuthApi } from '@/lib/session'
import { passwordsSignIn } from '@/lib/socialProviders'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
import { useSignupAge } from '@/lib/useSignupAge'
import { useSignupOpen } from '@/lib/useSignupOpen'

import { errorsOf, hasPendingVerifyEmail, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { Link, router } from 'expo-router'

export default function Signup() {
  const { t } = useTranslation()
  const signupOpen = useSignupOpen()
  const age = useSignupAge()
  const [names, setNames] = useState<Record<NameField, string>>({ first_name: '', last_name: '', username: '' })
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const [verifying, setVerifying] = useState(false)

  async function submit() {
    if (age.missing) {
      setError(t('birthDateMissing'))
      return
    }
    setSubmitting(true)
    setError(undefined)
    try {
      if (await age.stopped()) return
      const {
        data,
        error: response,
        response: http,
      } = await getAuthApi().signup({ email, ...phoneOf(phone), password, ...offeredValues(names), ...age.sent })
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data?.meta.is_authenticated) {
        router.replace('/(authenticated)/home')
        return
      }
      if (pendingFlow(response, 'verify_phone')) {
        router.push('/verify-phone')
        return
      }
      // Mandatory email verification answers 401 although the account was made.
      if (hasPendingVerifyEmail(response)) {
        setVerifying(true)
        return
      }
      if (await age.turnedAway(response)) return
      const authErrors = errorsOf(response)
      setError(authErrors?.[0]?.message ?? t('signupError'))
    } finally {
      setSubmitting(false)
    }
  }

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
      <InvitedAsNotice />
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
