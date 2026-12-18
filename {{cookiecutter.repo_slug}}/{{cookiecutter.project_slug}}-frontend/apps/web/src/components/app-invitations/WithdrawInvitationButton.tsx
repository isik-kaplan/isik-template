'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { anyVersion } from '@isikk/core'
import { useIdempotencyKey } from '@isikk/core/hooks'

/** Withdraws an unanswered invitation; its link stops working at once. */
export function WithdrawInvitationButton({ id }: { id: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const withdrawing = useIdempotencyKey()
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isSubmitting}
      onClick={() =>
        submit(() => createApi(apiOrigin()).withdrawInvitation(id, { ...anyVersion(), ...withdrawing.headerFor(id) }), {
          success: t('auth:invitationWithdrawn'),
          failure: t('auth:invitationWithdrawError'),
          onSuccess: () => {
            withdrawing.used()
            router.refresh()
          },
        })
      }
    >
      {t('auth:invitationWithdraw')}
    </Button>
  )
}
