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

import { AuthApi, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { detailOf } from '@isikk/core/allauth'
import { z } from 'zod'

/** Finishing an account started with another provider. */
export function useCompleteSignup({
  email,
  suggestedUsername,
  minLength,
  minimumAge,
}: {
  // Display only: the backend's pending sociallogin owns the email, whatever this form sends.
  email: string
  suggestedUsername: string
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
  /** The youngest age for an account, when the server asks for a birth date. */
  minimumAge?: number | null
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const shown = offeredNames()
  const age = useSignupAge(minimumAge)
  const schema = useMemo(
    () =>
      z.object({
        ...nameSchema(t),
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
      username: suggestedUsername,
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
        authApi.completeProviderSignup({
          email,
          ...phoneOf(value),
          password: value.password,
          ...shownNames(value, shown),
          ...age.sent(value),
        }),
      {
        // A 401 can mean success: mandatory verification creates the account without logging in.
        isSuccess: ({ data, error }) => Boolean(data) || detailOf(error) === undefined,
        failure: t('auth:completeSignupError'),
        leavesOnSuccess: true,
        onRefusal: age.onRefusal,
        onSuccess: ({ error, response }) => {
          if (pendingFlow(error, 'verify_phone')) {
            router.push(VERIFY_PHONE_PATH)
            return
          }
          router.push(response.status === 200 ? '/' : '/auth/signup-email-sent')
        },
      }
    )
  }

  return { form: { formState, formErrors, handleFormStateEvent }, shown, age, handleSubmit, setFormState, isSubmitting }
}
