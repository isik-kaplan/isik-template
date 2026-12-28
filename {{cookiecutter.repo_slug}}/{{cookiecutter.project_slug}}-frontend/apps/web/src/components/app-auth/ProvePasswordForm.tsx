'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useProvePassword } from '@/lib/useProvePassword'

import { FormField } from './FormField'
import { PasswordInput } from './PasswordInput'

export function ProvePasswordForm({ next }: { next: string }) {
  const { t } = useClientTranslation(['auth'])
  const { form, handleSubmit, isSubmitting } = useProvePassword({ next })
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <FormField
        form={form}
        name="password"
        label={t('auth:provePasswordLabel')}
        control={PasswordInput}
        autoComplete="current-password"
      />
      <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" disabled={isSubmitting}>
        {t('auth:provePasswordSubmit')}
      </Button>
    </form>
  )
}
