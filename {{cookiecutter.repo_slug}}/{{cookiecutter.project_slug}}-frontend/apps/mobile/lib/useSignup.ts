import { useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { type NameField, offeredValues } from '@/lib/names'
import { phoneOf } from '@/lib/phone'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
{%- if cookiecutter.invitations != "excluded" %}
import { wentToAddressCode } from '@/lib/useAddressCode'
import { useInvitedAs } from '@/lib/useInvitedAs'
{%- endif %}
import { useSignupAge } from '@/lib/useSignupAge'
import { useSignupOpen } from '@/lib/useSignupOpen'

import { errorsOf, hasPendingVerifyEmail, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { router } from 'expo-router'

/** Making an account: what is typed, sending it, and going on to what is still to be confirmed. */
export function useSignup() {
  const { t } = useTranslation()
  const signupOpen = useSignupOpen()
  const age = useSignupAge()
  const [names, setNames] = useState<Record<NameField, string>>({ first_name: '', last_name: '', username: '' })
{%- if cookiecutter.invitations != "excluded" %}
  const invited = useInvitedAs()
  const [typed, setEmail] = useState('')
  const email = invited?.email ?? typed
{%- else %}
  const [email, setEmail] = useState('')
{%- endif %}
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
{%- if cookiecutter.invitations != "excluded" %}
        if (await wentToAddressCode()) return
{%- endif %}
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

  return {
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
  }
}
