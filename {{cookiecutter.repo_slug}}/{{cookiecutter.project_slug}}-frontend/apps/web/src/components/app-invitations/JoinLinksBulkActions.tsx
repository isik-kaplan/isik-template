'use client'

import { BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useBulkAct } from '@/lib/bulkAct'

/** Shutting the picked join links for good. */
export function JoinLinksBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const revoke = useBulkAct(
    'join-links:revoke-picked',
    (ids, key) => createApi(apiOrigin()).revokeJoinLinks(ids, key),
    {
      success: t('auth:joinLinksRevoked'),
      failure: t('auth:joinLinksBulkError'),
    }
  )
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:joinLinksRevoke'),
          confirm: { title: t('auth:joinLinksRevokeTitle'), description: t('auth:joinLinksRevokeHint') },
          destructive: true,
          run: revoke,
        },
      ]}
    />
  )
}
