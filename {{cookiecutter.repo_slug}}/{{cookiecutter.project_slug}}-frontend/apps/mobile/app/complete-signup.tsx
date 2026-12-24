import { useEffect, useState } from 'react'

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
import { type NameField, offeredNames, offeredValues } from '@/lib/names'
import { phoneOf } from '@/lib/phone'
import { PHONE } from '@/lib/phoneOption'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
import { useSignupAge } from '@/lib/useSignupAge'

import { errorsOf, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { router } from 'expo-router'

// Re-fetches the pending signup rather than taking a route param, so a stale visit redirects to login.
export default function CompleteSignup() {
  const { t } = useTranslation()
  const age = useSignupAge()
  const [email, setEmail] = useState<string | undefined>()
  const [names, setNames] = useState<Record<NameField, string>>({ first_name: '', last_name: '', username: '' })
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    getAuthApi()
      .pendingProviderSignup()
      .then(({ data }) => {
        if (!data) {
          router.replace('/login')
          return
        }
        setEmail(data.data.user.email)
        setNames((current) => ({ ...current, username: data.data.user.username ?? '' }))
      })
  }, [])

  // A parameter, not closed-over state, so the caller passes the value the render guard narrowed.
  async function submit(email: string) {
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
        error: apiError,
        response: http,
      } = await getAuthApi().completeProviderSignup({
        email,
        ...phoneOf(phone),
        password,
        ...offeredValues(names),
        ...age.sent,
      })
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (pendingFlow(apiError, 'verify_phone')) {
        router.push('/verify-phone')
        return
      }
      if (await age.turnedAway(apiError)) return
      const authErrors = errorsOf(apiError)
      // A 401 can still mean created but awaiting email verification; only non-empty errors is a failure.
      if (data?.meta.is_authenticated || !authErrors?.length) {
        router.replace(data?.meta.is_authenticated ? '/(authenticated)/home' : '/login')
        return
      }
      setError(authErrors[0].message)
    } finally {
      setSubmitting(false)
    }
  }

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
