'use client'

import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { type ResetPasswordOptions, useResetPassword } from '@/lib/useResetPassword'

import { PasswordInput } from './PasswordInput'

export function ResetPasswordForm(options: ResetPasswordOptions) {
  const { t } = useClientTranslation(['auth'])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, setNewPassword } = useResetPassword(options)

  return (
    <form method="post" onSubmit={setNewPassword} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t('auth:resetPasswordNewPasswordLabel')}</Label>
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
      <div className="flex flex-col gap-2">
        <Label htmlFor="password_again">{t('auth:resetPasswordAgainLabel')}</Label>
        <PasswordInput
          id="password_again"
          name="password_again"
          autoComplete="new-password"
          value={formState.password_again}
          onChange={handleFormStateEvent('password_again')}
          {...refusedBy('password_again', formErrors?.password_again)}
        />
        <FieldError field="password_again">{formErrors?.password_again?.[0]}</FieldError>
      </div>
      <FieldError>{formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:resetPasswordSubmit')}
      </Button>
    </form>
  )
}
