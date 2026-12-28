import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'

type EmailAddress = { email: string; primary: boolean; verified: boolean }

/** The account's addresses: adding one, and what can be done to each. */
export function useEmails() {
  const { t } = useTranslation()
  const [emails, setEmails] = useState<EmailAddress[]>([])
  const [newEmail, setNewEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .emails()
      .then(({ data }) => {
        if (isMounted()) setEmails(data?.data ?? [])
      })
  }, [isMounted])

  async function addEmail() {
    setSubmitting(true)
    setError(undefined)
    try {
      const { data, error: response, response: http } = await getAuthApi().addEmail(newEmail)
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data) {
        setEmails(data.data)
        setNewEmail('')
        return
      }
      const authErrors = errorsOf(response)
      setError(authErrors?.[0]?.message ?? t('profileEmailsAddError'))
    } finally {
      setSubmitting(false)
    }
  }

  async function makePrimary(email: string) {
    const { data } = await getAuthApi().makeEmailPrimary(email)
    if (data) setEmails(data.data)
  }

  async function resendVerification(email: string) {
    await getAuthApi().resendEmailVerification(email)
  }

  async function remove(email: string) {
    const { data } = await getAuthApi().removeEmail(email)
    if (data) setEmails(data.data)
  }

  return { addEmail, makePrimary, resendVerification, remove, emails, newEmail, setNewEmail, error, submitting }
}
