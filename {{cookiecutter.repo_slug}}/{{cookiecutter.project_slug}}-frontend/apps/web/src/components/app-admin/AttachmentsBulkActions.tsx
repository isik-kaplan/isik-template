'use client'

import { BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { eachOf, useBulkAct } from '@/lib/bulkAct'

import { anyVersion, idempotencyKey } from '@isikk/core'

/** Deleting the picked files nothing shows any more. */
export function AttachmentsBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const remove = useBulkAct(
    'attachments:delete-picked',
    (ids, key) =>
      eachOf(ids, key, (id, each) =>
        createApi(apiOrigin()).deleteAttachment(id, { ...anyVersion(), ...idempotencyKey(each) })
      ),
    { success: t('auth:attachmentsDeleted'), failure: t('auth:attachmentsBulkError') }
  )
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:attachmentsDelete'),
          confirm: { title: t('auth:attachmentsDeleteTitle'), description: t('auth:attachmentsDeleteHint') },
          destructive: true,
          run: remove,
        },
      ]}
    />
  )
}
