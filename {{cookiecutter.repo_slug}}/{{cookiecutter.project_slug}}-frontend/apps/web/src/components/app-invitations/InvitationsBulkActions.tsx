'use client'

import { BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useBulkAct } from '@/lib/bulkAct'

/** Withdrawing the picked pending invitations; every one or, refused for one, none. */
export function InvitationsBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const withdraw = useBulkAct(
    'invitations:withdraw-picked',
    (ids, key) => createApi(apiOrigin()).withdrawInvitations(ids, key),
    { success: t('auth:invitationsWithdrawn'), failure: t('auth:invitationsBulkError') }
  )
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:invitationsWithdraw'),
          confirm: { title: t('auth:invitationsWithdrawTitle'), description: t('auth:invitationsWithdrawHint') },
          destructive: true,
          run: withdraw,
        },
      ]}
    />
  )
}
