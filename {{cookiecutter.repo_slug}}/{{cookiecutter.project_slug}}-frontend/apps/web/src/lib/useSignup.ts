'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { nameSchema, shownNames } from '@/components/app-auth/NameFields'
import { phoneOf, phoneSchema } from '@/components/app-auth/PhoneField'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { offeredNames } from '@/lib/names'
import { newPasswordSchema } from '@/lib/newPassword'
import { VERIFY_PHONE_PATH } from '@/lib/phone'
import { useAuthValidatedFormState } from '@/lib/submit'
import { birthDateSchema, useSignupAge } from '@/lib/useSignupAge'

import { AuthApi, hasPendingVerifyEmail, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { z } from 'zod'

/** Making an account: what is typed, sending it, and going on to what is still to be confirmed. */
export function useSignup({
  minLength,
  minimumAge,
  fixedEmail = '',
}: {
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
  /** The youngest age for an account, when the server asks for a birth date. */
  minimumAge?: number | null
  /** The only address this signup takes, when there is one. */
  fixedEmail?: string
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const shown = offeredNames()
  const age = useSignupAge(minimumAge)
  const schema = useMemo(
    () =>
      z.object({
        ...nameSchema(t),
        email: z.email(t('auth:validationEmailInvalid')),
        phone: phoneSchema(t),
        birth_date: birthDateSchema(t, age.asked),
        password: newPasswordSchema(t, minLength),
      }),
    [t, minLength, age.asked]
  )
  const { formState, formErrors, handleFormStateEvent, setFormState, isSubmitting, submit } = useAuthValidatedFormState(
    schema,
    {
      first_name: '',
      last_name: '',
      username: '',
      email: fixedEmail,
      phone: '',
      birth_date: '',
      password: '',
    }
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    const authApi = new AuthApi(authOrigin())
    await submit(
      (value) =>
        authApi.signup({
          email: value.email,
          ...phoneOf(value),
          password: value.password,
          ...shownNames(value, shown),
          ...age.sent(value),
        }),
      {
        // Mandatory verification answers a 401 naming what is owed: the number's code first, when one was given.
        isSuccess: ({ data, error, response }) =>
          Boolean(data) ||
          (response.status === 401 && (hasPendingVerifyEmail(error) || Boolean(pendingFlow(error, 'verify_phone')))),
        failure: t('auth:signupError'),
        leavesOnSuccess: true,
        onRefusal: age.onRefusal,
        onSuccess: ({ error }) =>
          router.push(pendingFlow(error, 'verify_phone') ? VERIFY_PHONE_PATH : '/auth/signup-email-sent'),
      }
    )
  }

  return { form: { formState, formErrors, handleFormStateEvent }, shown, age, handleSubmit, setFormState, isSubmitting }
}
