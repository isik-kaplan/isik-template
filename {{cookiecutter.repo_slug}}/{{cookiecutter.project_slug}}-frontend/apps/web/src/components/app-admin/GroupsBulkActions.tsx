'use client'

import { BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useBulkAct } from '@/lib/bulkAct'

/** Deleting the picked groups, and with them what they gave their members. */
export function GroupsBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const remove = useBulkAct('groups:delete-picked', (ids, key) => createApi(apiOrigin()).deleteGroups(ids, key), {
    success: t('auth:groupsDeleted'),
    failure: t('auth:groupsBulkError'),
  })
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:groupsDelete'),
          confirm: { title: t('auth:groupsDeleteTitle'), description: t('auth:groupsDeleteHint') },
          destructive: true,
          run: remove,
        },
      ]}
    />
  )
}
