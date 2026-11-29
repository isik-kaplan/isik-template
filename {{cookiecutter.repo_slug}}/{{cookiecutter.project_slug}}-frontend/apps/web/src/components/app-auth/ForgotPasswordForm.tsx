'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { useAuthValidatedFormState } from '@/lib/submit'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { z } from 'zod'

export function ForgotPasswordForm() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const schema = useMemo(() => z.object({ email: z.email(t('auth:validationEmailInvalid')) }), [t])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit } = useAuthValidatedFormState(schema, {
    email: '',
  })

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    // allauth answers the same for an unregistered address, so success never says whether it exists.
    await submit(({ email }) => new AuthApi(authOrigin()).requestPasswordReset(email), {
      failure: t('auth:forgotPasswordError'),
      leavesOnSuccess: true,
      onSuccess: () => router.push('/auth/password-reset-email-sent'),
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t('auth:forgotPasswordEmailLabel')}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          value={formState.email}
          onChange={handleFormStateEvent('email')}
        />
        {formErrors?.email && <p className="text-destructive text-sm">{formErrors.email[0]}</p>}
      </div>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:forgotPasswordSubmit')}
      </Button>
    </form>
  )
}
