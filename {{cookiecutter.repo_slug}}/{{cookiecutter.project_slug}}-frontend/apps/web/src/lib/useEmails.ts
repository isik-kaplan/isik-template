'use client'

import { useMemo, useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAuthValidatedFormState } from '@/lib/submit'
import type { EmailAddress } from '@/lib/useEmailRowActions'
import { useEmailRowActions } from '@/lib/useEmailRowActions'

import { z } from 'zod'

/** The account's addresses: adding one, and what can be done to each. */
export function useEmails({ initialEmails }: { initialEmails: EmailAddress[] }) {
  const { t } = useClientTranslation(['auth'])
  const addEmailSchema = useMemo(() => z.object({ email: z.email(t('auth:validationEmailInvalid')) }), [t])
  const [emails, setEmails] = useState(initialEmails)
  const { formState, handleFormStateEvent, formErrors, isSubmitting, submit, resetFormState } =
    useAuthValidatedFormState(addEmailSchema, { email: '' })
  const actions = useEmailRowActions(t, setEmails)
  const { resendVerification } = actions
  // Resumed after a proof for the same address.
  const makePrimary = useResumableAct('emails:primary', actions.makePrimary)
  const remove = useResumableAct('emails:remove', actions.remove)

  async function handleAddEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    await submit(({ email }) => createAuthApi(authOrigin()).addEmail(email), {
      success: t('auth:profileEmailAdded'),
      failure: t('auth:profileEmailAddError'),
      onSuccess: ({ data }) => {
        setEmails(data.data as EmailAddress[])
        resetFormState()
      },
    })
  }

  return {
    makePrimary,
    remove,
    handleAddEmail,
    emails,
    formState,
    handleFormStateEvent,
    formErrors,
    isSubmitting,
    resendVerification,
  }
}
