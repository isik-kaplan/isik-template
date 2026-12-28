'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useChangePassword } from '@/lib/useChangePassword'

import { FormField } from './FormField'
import { PasswordInput } from './PasswordInput'

export type ChangePasswordFormProps = {
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
}

export function ChangePasswordForm({ minLength }: ChangePasswordFormProps) {
  const { t } = useClientTranslation(['auth'])
  const { form, handleSubmit, isSubmitting } = useChangePassword({ minLength })
  return (
    <form method="post" onSubmit={handleSubmit}>
      <div className="flex max-w-md flex-col gap-4 p-5">
        <FormField
          form={form}
          name="current_password"
          label={t('auth:changePasswordCurrentLabel')}
          control={PasswordInput}
          autoComplete="current-password"
        />
        <FormField
          form={form}
          name="new_password"
          label={t('auth:changePasswordNewLabel')}
          control={PasswordInput}
          autoComplete="new-password"
        />
        <FormField
          form={form}
          name="new_password_again"
          label={t('auth:changePasswordAgainLabel')}
          control={PasswordInput}
          autoComplete="new-password"
        />
        <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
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
