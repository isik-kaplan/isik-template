import { useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { afterLink, linkTaken } from '@/lib/linkAnswer'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'
import { usePasswordMinLength } from '@/lib/usePasswordMinLength'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { router } from 'expo-router'

/** Setting a new password with an emailed link's key: what is typed, sending it, and where it goes then. */
export function useResetPassword(resetKey: string) {
  const { t } = useTranslation()
  const minLength = usePasswordMinLength()
  const [password, setPassword] = useState('')
  const [passwordAgain, setPasswordAgain] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    setError(undefined)
    const atLeast = minLength ?? 0
    if (password.length < atLeast) {
      setError(t('resetPasswordTooShort', { count: atLeast }))
      return
    }
    // Typed twice, so a slip of the finger doesn't become a password nobody knows.
    if (passwordAgain !== password) {
      setError(t('profilePasswordMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const { error: answer, response } = await getAuthApi().resetPassword(resetKey, password)
      if (linkTaken(response, answer)) {
        router.replace(afterLink(response, answer))
        return
      }
      setError(tooManyRequestsMessage(t, response) ?? errorsOf(answer)?.[0]?.message ?? t('resetPasswordError'))
    } finally {
      setSubmitting(false)
    }
  }

  return { password, setPassword, passwordAgain, setPasswordAgain, error, submitting, submit }
}
