'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

/** Accepting carries the invitation into signup; declining a personal one says no without an account. */
export function InvitationAnswer({ token, declinable }: { token: string; declinable: boolean }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const [declined, setDeclined] = useState(false)
  const api = () => createApi(apiOrigin())

  if (declined) return <p className="text-sm">{t('auth:invitationDeclined')}</p>
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        disabled={isSubmitting}
        onClick={() =>
          submit(() => api().claimInvitation(token), {
            failure: t('auth:invitationGone'),
            leavesOnSuccess: true,
            onSuccess: () => router.push('/auth/signup'),
          })
        }
      >
        {t('auth:invitationAccept')}
      </Button>
      {declinable && (
        <Button
          variant="outline"
          disabled={isSubmitting}
          onClick={() =>
            submit(() => api().declineInvitation(token), {
              failure: t('auth:invitationGone'),
              onSuccess: () => setDeclined(true),
            })
          }
        >
          {t('auth:invitationDecline')}
        </Button>
      )}
    </div>
  )
}
