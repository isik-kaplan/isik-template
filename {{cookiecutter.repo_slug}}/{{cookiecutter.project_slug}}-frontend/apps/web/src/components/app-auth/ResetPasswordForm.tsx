'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { Button } from '@/components/base/button'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { useAuthValidatedFormState } from '@/lib/submit'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { PasswordInput } from './PasswordInput'
import { detailOf } from '@isikk/core/allauth'
import { z } from 'zod'

export function ResetPasswordForm({ resetKey }: { resetKey: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const schema = useMemo(
    () =>
      z
        .object({ password: z.string().min(12, t('auth:validationPasswordMinLength')), password_again: z.string() })
        // Typed twice, so a slip of the finger doesn't become a password nobody knows.
        .refine((value) => value.password_again === value.password, {
          message: t('auth:validationPasswordsDiffer'),
          path: ['password_again'],
        }),
    [t]
  )
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit } = useAuthValidatedFormState(schema, {
    password: '',
    password_again: '',
  })

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    await submit(({ password }) => new AuthApi(authOrigin()).resetPassword(resetKey, password), {
      // A valid key can still answer 401; only a bad one carries `errors`.
      isSuccess: ({ data, error }) => Boolean(data) || detailOf(error) === undefined,
      failure: t('auth:resetPasswordError'),
      leavesOnSuccess: true,
      onSuccess: ({ response }) => router.push(response.status === 200 ? '/' : '/auth/login'),
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t('auth:resetPasswordNewPasswordLabel')}</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          value={formState.password}
          onChange={handleFormStateEvent('password')}
        />
        {formErrors?.password && <p className="text-destructive text-sm">{formErrors.password[0]}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password_again">{t('auth:resetPasswordAgainLabel')}</Label>
        <PasswordInput
          id="password_again"
          name="password_again"
          autoComplete="new-password"
          value={formState.password_again}
          onChange={handleFormStateEvent('password_again')}
        />
        {formErrors?.password_again && <p className="text-destructive text-sm">{formErrors.password_again[0]}</p>}
      </div>
      {formErrors?.non_field_errors && <p className="text-destructive text-sm">{formErrors.non_field_errors[0]}</p>}
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:resetPasswordSubmit')}
      </Button>
    </form>
  )
}
