'use client'

import { useRouter } from 'next/navigation'

import { useMemo, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { useAuthValidatedFormState } from '@/lib/submit'

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

import { z } from 'zod'

export type Recipient = components['schemas']['ReauthenticationRecipient']

/** Proving who it is with a code sent to an address or number of theirs. */
export function useProveByCode({ next }: { next: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [sendFailed, setSendFailed] = useState(false)
  const schema = useMemo(() => z.object({ code: z.string().trim().min(1, t('auth:proveCodeRequired')) }), [t])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit } = useAuthValidatedFormState(schema, {
    code: '',
  })

  async function send(recipient: Recipient) {
    setIsSending(true)
    const { error } = await createAuthApi(authOrigin()).requestReauthenticationCode(
      recipient.email ? { email: recipient.email } : { phone: recipient.phone! }
    )
    setIsSending(false)
    setSendFailed(Boolean(error))
    if (!error) setSentTo(recipient.email ?? recipient.phone!)
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    await submit(({ code }) => createAuthApi(authOrigin()).confirmReauthenticationCode(code), {
      failure: t('auth:proveCodeError'),
      leavesOnSuccess: true,
      onSuccess: () => router.replace(next),
    })
  }

  return {
    form: { formState, formErrors, handleFormStateEvent },
    send,
    handleSubmit,
    sentTo,
    isSending,
    sendFailed,
    isSubmitting,
  }
}
