'use client'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { newPasswordSchema } from '@/lib/newPassword'
import { useAuthValidatedFormState } from '@/lib/submit'

import { z } from 'zod'

/** Changing the password. */
export function useChangePassword({
  minLength,
}: {
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
}) {
  const { t } = useClientTranslation(['auth'])
  // allauth's param names, not camelCase: toFormErrors groups server errors by the literal param.
  const schema = useMemo(
    () =>
      z
        .object({
          current_password: z.string().min(1, t('auth:validationPasswordRequired')),
          new_password: newPasswordSchema(t, minLength),
          new_password_again: z.string(),
        })
        // Typed twice, so a slip of the finger doesn't become a password nobody knows.
        .refine((value) => value.new_password_again === value.new_password, {
          message: t('auth:validationPasswordsDiffer'),
          path: ['new_password_again'],
        }),
    [t, minLength]
  )
  const { formState, formErrors, handleFormStateEvent, setFormState, isSubmitting, submit } = useAuthValidatedFormState(
    schema,
    { current_password: '', new_password: '', new_password_again: '' }
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    await submit(
      // The repeat is this form's own check; allauth is sent the two it asks for.
      ({ current_password, new_password }) =>
        createAuthApi(authOrigin()).changePassword({ current_password, new_password }),
      {
        success: t('auth:changePasswordSuccess'),
        failure: t('auth:changePasswordError'),
        onSuccess: () => setFormState({ current_password: '', new_password: '', new_password_again: '' }),
      }
    )
  }

  return { form: { formState, formErrors, handleFormStateEvent }, handleSubmit, isSubmitting }
}
