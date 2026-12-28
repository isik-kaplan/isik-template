import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { type NameField, offeredValues } from '@/lib/names'
import { phoneOf } from '@/lib/phone'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
import { useSignupAge } from '@/lib/useSignupAge'

import { errorsOf, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { router } from 'expo-router'

/** Finishing an account a provider began. The pending signup is read again rather than taken from the route, so a
 *  stale visit goes to login. */
export function useCompleteSignup() {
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
