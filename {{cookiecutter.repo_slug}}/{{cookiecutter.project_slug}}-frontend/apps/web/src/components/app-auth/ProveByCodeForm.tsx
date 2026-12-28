'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { type Recipient, useProveByCode } from '@/lib/useProveByCode'

import { FormField } from './FormField'

/** Without passwords: a code sent to one of the account's verified addresses or numbers. */
export function ProveByCodeForm({ recipients, next }: { recipients: Recipient[]; next: string }) {
  const { t } = useClientTranslation(['auth'])
  const { form, send, handleSubmit, sentTo, isSending, sendFailed, isSubmitting } = useProveByCode({ next })
  if (sentTo === null) {
    return (
      <div className="flex flex-col gap-2">
        {recipients.map((recipient) => {
          const to = recipient.email ?? recipient.phone!
          return (
            <Button key={to} variant="outline" disabled={isSending} onClick={() => send(recipient)}>
              {t('auth:proveCodeSend', { to })}
            </Button>
          )
        })}
        {sendFailed && <FieldError>{t('auth:proveCodeSendError')}</FieldError>}
      </div>
    )
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">{t('auth:proveCodeSent', { to: sentTo })}</p>
      <FormField form={form} name="code" label={t('auth:proveCodeLabel')} autoComplete="one-time-code" />
      <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" disabled={isSubmitting}>
        {t('auth:proveCodeSubmit')}
      </Button>
    </form>
  )
}
