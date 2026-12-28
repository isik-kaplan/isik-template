'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { usePasskeySignIn } from '@/lib/usePasskeySignIn'

/** Signing in with a passkey alone, which stands for both factors; only offered where the browser has passkeys. */
export function PasskeySignIn({ redirectTo }: { redirectTo: string }) {
  const { t } = useClientTranslation(['auth'])
  const { usable, signIn, isSubmitting, error } = usePasskeySignIn({ redirectTo })
  if (!usable) return null

  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" className="w-full" onClick={signIn} disabled={isSubmitting}>
        {t('auth:loginWithPasskey')}
      </Button>
      <FieldError>{error}</FieldError>
    </div>
  )
}
