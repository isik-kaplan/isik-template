import { useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
{%- if cookiecutter.invitations != "excluded" %}
import { wentToAddressCode } from '@/lib/useAddressCode'
{%- endif %}

import { errorsOf, hasPendingVerifyEmail, pendingMfaTypes } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { router } from 'expo-router'

/** Confirming a number by the code texted to it, asking for another code, and correcting the number. */
export function useVerifyPhone() {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [number, setNumber] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  async function verify() {
    setSubmitting(true)
    setError(undefined)
    setNotice(undefined)
    try {
      const { data, error: response, response: http } = await getAuthApi().verifyPhone(code.trim())
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data?.meta.is_authenticated) {
        router.replace('/(authenticated)/home')
        return
      }
      // After a signup the address is owed next, by a link in the mail; after a login, maybe a second factor.
      if (hasPendingVerifyEmail(response)) {
{%- if cookiecutter.invitations != "excluded" %}
        if (await wentToAddressCode()) return
{%- endif %}
        setNotice(t('verifyPhoneThenEmail'))
        return
      }
      if (pendingMfaTypes(response) !== null) {
        router.push('/two-factor')
        return
      }
      setError(errorsOf(response)?.[0]?.message ?? t('verifyPhoneError'))
    } finally {
      setSubmitting(false)
    }
  }

  async function resend() {
    setError(undefined)
    const { response } = await getAuthApi().resendPhoneCode()
    if (response.ok) setNotice(t('verifyPhoneResent'))
    else setError(tooManyRequestsMessage(t, response) ?? t('verifyPhoneResendError'))
  }

  async function change() {
    setError(undefined)
    const { data, error: response, response: http } = await getAuthApi().changePhone(number)
    if (data) {
      setNumber('')
      setNotice(t('verifyPhoneChanged'))
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('verifyPhoneChangeError'))
  }

  return { verify, resend, change, code, setCode, number, setNumber, error, notice, submitting }
}
