'use client'

import { useMemo } from 'react'
import type React from 'react'

import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { newPasswordSchema } from '@/lib/newPassword'
import { useAuthValidatedFormState } from '@/lib/submit'

import { PasswordInput } from './PasswordInput'
import { z } from 'zod'

export type ChangePasswordFormProps = {
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
}

export function ChangePasswordForm({ minLength }: ChangePasswordFormProps) {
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

  return (
    <form method="post" onSubmit={handleSubmit}>
      <div className="flex max-w-md flex-col gap-4 p-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="current_password">{t('auth:changePasswordCurrentLabel')}</Label>
          <PasswordInput
            id="current_password"
            name="current_password"
            autoComplete="current-password"
            value={formState.current_password}
            onChange={handleFormStateEvent('current_password')}
            {...refusedBy('current_password', formErrors?.current_password)}
          />
          <FieldError field="current_password">{formErrors?.current_password?.[0]}</FieldError>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="new_password">{t('auth:changePasswordNewLabel')}</Label>
          <PasswordInput
            id="new_password"
            name="new_password"
            autoComplete="new-password"
            value={formState.new_password}
            onChange={handleFormStateEvent('new_password')}
            {...refusedBy('new_password', formErrors?.new_password)}
          />
          <FieldError field="new_password">{formErrors?.new_password?.[0]}</FieldError>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="new_password_again">{t('auth:changePasswordAgainLabel')}</Label>
          <PasswordInput
            id="new_password_again"
            name="new_password_again"
            autoComplete="new-password"
            value={formState.new_password_again}
            onChange={handleFormStateEvent('new_password_again')}
            {...refusedBy('new_password_again', formErrors?.new_password_again)}
          />
          <FieldError field="new_password_again">{formErrors?.new_password_again?.[0]}</FieldError>
        </div>
        <FieldError>{formErrors?.non_field_errors?.[0]}</FieldError>
      </div>
      {/* The panel's foot, inside the form so the button submits it. */}
      <div className="flex justify-end border-t border-border bg-muted/30 px-5 py-3">
        <Button type="submit" disabled={isSubmitting}>
          {t('auth:changePasswordSubmit')}
        </Button>
      </div>
    </form>
  )
}
