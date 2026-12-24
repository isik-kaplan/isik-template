'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { offeredNames } from '@/lib/names'
import { newPasswordSchema } from '@/lib/newPassword'
import { VERIFY_PHONE_PATH } from '@/lib/phone'
import { useAuthValidatedFormState } from '@/lib/submit'
import { birthDateSchema, useSignupAge } from '@/lib/useSignupAge'

import { AuthApi, hasPendingVerifyEmail, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { BirthDateField } from './BirthDateField'
import { NameFields, nameSchema, shownNames } from './NameFields'
import { PasswordInput } from './PasswordInput'
import { PhoneField, phoneOf, phoneSchema } from './PhoneField'
import { z } from 'zod'

export type SignupFormProps = {
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
  /** The youngest age for an account, when the server asks for a birth date. */
  minimumAge?: number | null
}

export function SignupForm({ minLength, minimumAge }: SignupFormProps) {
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
      email: '',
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

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <NameFields shown={shown} values={formState} errors={formErrors} onChange={handleFormStateEvent} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t('auth:signupEmailLabel')}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          value={formState.email}
          onChange={handleFormStateEvent('email')}
          {...refusedBy('email', formErrors?.email)}
        />
        <FieldError field="email">{formErrors?.email?.[0]}</FieldError>
      </div>
      <PhoneField value={formState.phone} error={formErrors?.phone?.[0]} onChange={handleFormStateEvent('phone')} />
      {age.asked && (
        <BirthDateField
          error={formErrors?.birth_date?.[0]}
          onChange={(birth_date) => setFormState((current) => ({ ...current, birth_date }))}
        />
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t('auth:signupPasswordLabel')}</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          value={formState.password}
          onChange={handleFormStateEvent('password')}
          {...refusedBy('password', formErrors?.password)}
        />
        <FieldError field="password">{formErrors?.password?.[0]}</FieldError>
      </div>
      <FieldError>{formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:signupSubmit')}
      </Button>
    </form>
  )
}
