import { useState } from 'react'

import { getAuthApi } from '@/lib/session'

/** Asking for a password reset link: the address typed, sending it, and whether it was asked for. */
export function useForgotPassword() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit() {
    setSubmitting(true)
    // allauth never reveals whether the address is registered, so every answer reads as sent.
    await getAuthApi().requestPasswordReset(email)
    setSent(true)
  }

  return { email, setEmail, submitting, sent, submit }
}
