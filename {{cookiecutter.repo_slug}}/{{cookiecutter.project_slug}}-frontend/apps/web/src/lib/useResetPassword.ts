'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { authOrigin } from './authOrigin'
import { newPasswordSchema } from './newPassword'
import { useAuthValidatedFormState } from './submit'
import { detailOf } from '@isikk/core/allauth'
import { z } from 'zod'

export type ResetPasswordOptions = {
  /** The key of the emailed link, decoded. */
  resetKey: string
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
}

/** Setting a new password with an emailed link: what the form holds, sending it, and where it goes then. */
export function useResetPassword({ resetKey, minLength }: ResetPasswordOptions) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const schema = useMemo(
    () =>
      z
        .object({ password: newPasswordSchema(t, minLength), password_again: z.string() })
        // Typed twice, so a slip of the finger doesn't become a password nobody knows.
        .refine((value) => value.password_again === value.password, {
          message: t('auth:validationPasswordsDiffer'),
          path: ['password_again'],
        }),
    [t, minLength]
  )
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit } = useAuthValidatedFormState(schema, {
    password: '',
    password_again: '',
  })

  async function setNewPassword(event: React.FormEvent) {
    event.preventDefault()

    await submit(({ password }) => new AuthApi(authOrigin()).resetPassword(resetKey, password), {
      // A valid key can still answer 401; only a bad one carries `errors`.
      isSuccess: ({ data, error }) => Boolean(data) || detailOf(error) === undefined,
      failure: t('auth:resetPasswordError'),
      leavesOnSuccess: true,
      onSuccess: ({ response }) => router.push(response.status === 200 ? '/' : '/auth/login'),
    })
  }

  return { formState, formErrors, handleFormStateEvent, isSubmitting, setNewPassword }
}
