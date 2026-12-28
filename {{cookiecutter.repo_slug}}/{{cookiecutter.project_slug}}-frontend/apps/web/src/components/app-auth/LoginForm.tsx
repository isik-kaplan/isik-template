'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useLogin } from '@/lib/useLogin'

import { FormField } from './FormField'
import { PasswordInput } from './PasswordInput'

export function LoginForm({ redirectTo = '/' }: { redirectTo?: string }) {
  const { t } = useClientTranslation(['auth'])
  const { form, handleSubmit, label, isSubmitting } = useLogin({ redirectTo })
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <FormField form={form} name="login" label={label} autoComplete="username" />
      <FormField
        form={form}
        name="password"
        label={t('auth:loginPasswordLabel')}
        control={PasswordInput}
        autoComplete="current-password"
      />
      <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:loginSubmit')}
      </Button>
    </form>
  )
}
