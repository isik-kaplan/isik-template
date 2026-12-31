import { useEffect, useState } from 'react'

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

import { errorsOf, {% if cookiecutter.invitations != "excluded" %}hasPendingVerifyEmail, {% endif %}pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { router } from 'expo-router'

/** Finishing an account a provider began. The pending signup is read again rather than taken from the route, so a
 *  stale visit goes to login. */
export function useCompleteSignup() {
  const { t } = useTranslation()
  const age = useSignupAge()
{%- if cookiecutter.invitations != "excluded" %}
  const invited = useInvitedAs()
  const [own, setEmail] = useState<string | undefined>()
  // An invitation may name another of the addresses the provider lists.
  const email = own && (invited?.email ?? own)
{%- else %}
  const [email, setEmail] = useState<string | undefined>()
{%- endif %}
  const [names, setNames] = useState<Record<NameField, string>>({ first_name: '', last_name: '', username: '' })
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    getAuthApi()
      .pendingProviderSignup()
      .then(async ({ data }) => {
        if (!data) {
{%- if cookiecutter.invitations != "excluded" %}
          // A provider's sign-in that still owes its address's code lands here too.
          if (await wentToAddressCode()) return
{%- endif %}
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
{%- if cookiecutter.invitations != "excluded" %}
      if (hasPendingVerifyEmail(apiError) && (await wentToAddressCode())) return
{%- endif %}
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

  return {
    age,
    email,
    names,
    setNames,
    phone,
    setPhone,
    password,
    setPassword,
    error,
    submitting,
    submit,
  }
}
