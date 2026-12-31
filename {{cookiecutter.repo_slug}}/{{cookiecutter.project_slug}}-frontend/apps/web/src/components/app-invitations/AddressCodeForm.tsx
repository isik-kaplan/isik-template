'use client'

import { FormField } from '@/components/app-auth/FormField'
import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useAddressCode } from '@/lib/useAddressCode'

export function AddressCodeForm() {
  const { t } = useClientTranslation(['auth'])
  const { form, confirm, resend, isResending } = useAddressCode()
  return (
    <div className="flex flex-col gap-4">
      <form method="post" onSubmit={confirm} className="flex flex-col gap-4">
        <FormField form={form} name="key" label={t('auth:addressCodeLabel')} autoComplete="one-time-code" />
        <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
        <Button type="submit" className="w-full" disabled={form.isSubmitting}>
          {t('auth:addressCodeSubmit')}
        </Button>
      </form>
      <Button variant="ghost" onClick={resend} disabled={isResending}>
        {t('auth:addressCodeResend')}
      </Button>
    </div>
  )
}
