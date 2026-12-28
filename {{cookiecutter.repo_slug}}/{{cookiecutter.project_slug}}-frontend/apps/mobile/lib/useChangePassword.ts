import { useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

/** Changing the password, the new one typed twice. */
export function useChangePassword() {
  const { t } = useTranslation()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordAgain, setNewPasswordAgain] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    setError(undefined)
    setSuccess(false)
    // Typed twice, so a slip of the finger doesn't become a password nobody knows.
    if (newPasswordAgain !== newPassword) {
      setError(t('profilePasswordMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const {
        data,
        error: response,
        response: http,
      } = await getAuthApi().changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data) {
        setCurrentPassword('')
        setNewPassword('')
        setNewPasswordAgain('')
        setSuccess(true)
        return
      }
      const authErrors = errorsOf(response)
      setError(authErrors?.[0]?.message ?? t('profilePasswordError'))
    } finally {
      setSubmitting(false)
    }
  }

  return {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    newPasswordAgain,
    setNewPasswordAgain,
    error,
    success,
    submitting,
    submit,
  }
}
