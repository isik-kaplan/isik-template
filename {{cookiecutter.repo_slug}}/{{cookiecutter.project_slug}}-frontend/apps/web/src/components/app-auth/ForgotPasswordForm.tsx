'use client'

import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { useForgotPassword } from '@/lib/useForgotPassword'

export function ForgotPasswordForm() {
  const { t } = useClientTranslation(['auth'])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, askForLink } = useForgotPassword()

  return (
    <form method="post" onSubmit={askForLink} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t('auth:forgotPasswordEmailLabel')}</Label>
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
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:forgotPasswordSubmit')}
      </Button>
    </form>
  )
}
