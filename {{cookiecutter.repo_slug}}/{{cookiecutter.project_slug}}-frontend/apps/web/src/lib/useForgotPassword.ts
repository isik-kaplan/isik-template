'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { authOrigin } from './authOrigin'
import { useAuthValidatedFormState } from './submit'
import { z } from 'zod'

/** Asking for a password reset link: what the form holds, and sending it. */
export function useForgotPassword() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const schema = useMemo(() => z.object({ email: z.email(t('auth:validationEmailInvalid')) }), [t])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit } = useAuthValidatedFormState(schema, {
    email: '',
  })

  async function askForLink(event: React.FormEvent) {
    event.preventDefault()
    // allauth answers the same for an unregistered address, so success never says whether it exists.
    await submit(({ email }) => new AuthApi(authOrigin()).requestPasswordReset(email), {
      failure: t('auth:forgotPasswordError'),
      leavesOnSuccess: true,
      onSuccess: () => router.push('/auth/password-reset-email-sent'),
    })
  }

  return { formState, formErrors, handleFormStateEvent, isSubmitting, askForLink }
}
