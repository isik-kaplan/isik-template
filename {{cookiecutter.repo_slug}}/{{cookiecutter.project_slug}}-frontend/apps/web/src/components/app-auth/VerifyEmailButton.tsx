'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useVerifyEmail } from '@/lib/useVerifyEmail'

export function VerifyEmailButton({ verificationKey }: { verificationKey: string }) {
  const { t } = useClientTranslation(['auth'])
  const { handleClick, isSubmitting, error } = useVerifyEmail({ verificationKey })
  return (
    <div className="flex flex-col gap-2">
      <Button onClick={handleClick} className="w-full" disabled={isSubmitting}>
        {t('auth:verifyEmailSubmit')}
      </Button>
      <FieldError>{error}</FieldError>
    </div>
  )
}
