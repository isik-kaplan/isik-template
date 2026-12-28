'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { useAuthValidatedFormState } from '@/lib/submit'

import { z } from 'zod'

/** Proving who it is with the password. */
export function useProvePassword({ next }: { next: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const schema = useMemo(() => z.object({ password: z.string().min(1, t('auth:validationPasswordRequired')) }), [t])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit } = useAuthValidatedFormState(schema, {
    password: '',
  })

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    await submit(({ password }) => createAuthApi(authOrigin()).reauthenticate(password), {
      failure: t('auth:provePasswordError'),
      leavesOnSuccess: true,
      onSuccess: () => router.replace(next),
    })
  }

  return { form: { formState, formErrors, handleFormStateEvent }, handleSubmit, isSubmitting }
}
