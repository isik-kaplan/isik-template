'use client'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { useVerifyPhone } from '@/lib/useVerifyPhone'

/** The code allauth texted at signup, or at a login by a number never verified. */
export function VerifyPhoneForm({ redirectTo }: { redirectTo: string }) {
  const { t } = useClientTranslation(['auth'])
  const { code, number, resending, verify, resend, change, changing, setChanging } = useVerifyPhone({ redirectTo })
  return (
    <div className="flex flex-col gap-4">
      <form method="post" onSubmit={verify} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">{t('auth:verifyPhoneCodeLabel')}</Label>
          <Input
            id="code"
            name="code"
            autoComplete="one-time-code"
            autoFocus
            value={code.formState.code}
            onChange={code.handleFormStateEvent('code')}
            errorText={(code.formErrors?.code ?? code.formErrors?.non_field_errors)?.join('\n')}
          />
        </div>
        <Button type="submit" className="w-full" disabled={code.isSubmitting}>
          {t('auth:verifyPhoneSubmit')}
        </Button>
      </form>
      <Button variant="ghost" onClick={resend} disabled={resending.isSubmitting}>
        {t('auth:verifyPhoneResend')}
      </Button>
      {changing ? (
        <form method="post" onSubmit={change} className="flex items-start gap-2">
          <Input
            name="phone"
            type="tel"
            autoComplete="tel"
            aria-label={t('auth:signupPhoneLabel')}
            placeholder="+14155550123"
            value={number.formState.phone}
            onChange={number.handleFormStateEvent('phone')}
            errorText={(number.formErrors?.phone ?? number.formErrors?.non_field_errors)?.join('\n')}
          />
          <Button type="submit" disabled={number.isSubmitting}>
            {t('auth:verifyPhoneChangeSubmit')}
          </Button>
        </form>
      ) : (
        <Button variant="link" onClick={() => setChanging(true)}>
          {t('auth:verifyPhoneChangeAction')}
        </Button>
      )}
    </div>
  )
}
