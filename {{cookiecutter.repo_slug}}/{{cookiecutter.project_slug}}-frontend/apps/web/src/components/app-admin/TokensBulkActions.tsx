'use client'

import { useRouter } from 'next/navigation'

import { type BulkAction, BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Revoking the picked tokens at once; each stops working there and then. */
export function TokensBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { submit } = useAPISubmit()
  const revoking = useIdempotencyKey()

  // Resumes on the way back from proving who's revoking them, with the ones picked then.
  const revoke = useResumableAct('staff-tokens:revoke-picked', (ids: string[]) =>
    submit(() => createApi(apiOrigin()).revokeStaffPersonalAccessTokens(ids, revoking.keyFor(ids)), {
      success: t('auth:staffTokensRevoked'),
      failure: t('auth:staffTokensRevokeError'),
      onSuccess: () => {
        revoking.used()
        router.refresh()
      },
    })
  )

  const actions: BulkAction[] = [
    {
      label: t('auth:staffTokensRevoke'),
      confirm: { title: t('auth:staffTokensRevokeTitle'), description: t('auth:staffTokensRevokeHint') },
      destructive: true,
      run: (ids) => revoke(ids),
    },
  ]
  return <BulkActions count={(picked) => t('auth:adminPicked', { count: picked })} actions={actions} />
}
