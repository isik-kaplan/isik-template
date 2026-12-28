'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableAct } from '@/lib/pendingAct'

import { detailOf } from '@isikk/core/allauth'
import { toast } from 'sonner'

export type Session = {
  id: number
  ip: string
  is_current: boolean
  user_agent: string
  created_at: number
}

/** Where this person is signed in, and signing out of some of it. */
export function useSessions(initialSessions: Session[]) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [sessions, setSessions] = useState(initialSessions)
  const [pending, setPending] = useState<number[] | null>(null)
  const others = sessions.filter((session) => !session.is_current)

  // Resumed after a proof with the same sessions, so the proof goes to the button that asked for it.
  const revoke = useResumableAct('sessions:end', async ({ ids, others }: { ids: number[]; others: boolean }) => {
    const successMessage = others ? t('auth:profileSessionsOthersRevoked') : t('auth:profileSessionsRevoked')
    setPending(ids)
    const { data, error } = await createAuthApi(authOrigin()).endSessions(ids)
    setPending(null)

    if (data) {
      setSessions(data.data as Session[])
      toast.success(successMessage)
      // Ending your own session: the layout's gate decides where to send this tab.
      router.refresh()
      return
    }

    toast.error(detailOf(error) ?? t('auth:profileSessionsRevokeError'))
  })

  return { sessions, others, pending, revoke }
}
