'use client'

import { bulkActs } from '@/components/app/act'

import { eachOf } from '@/lib/bulkAct'

import { anyVersion, idempotencyKey } from '@isikk/core'

/** Deleting the picked files nothing shows any more. */
export const AttachmentsBulkActions = bulkActs([
  {
    name: 'attachments:delete-picked',
    destructive: true,
    call: (api, ids, { key }) =>
      eachOf(ids, key, (id, itsKey) => api.deleteAttachment(id, { ...anyVersion(), ...idempotencyKey(itsKey) })),
    words: (t) => ({
      label: t('auth:attachmentsDelete'),
      title: t('auth:attachmentsDeleteTitle'),
      hint: t('auth:attachmentsDeleteHint'),
      done: t('auth:attachmentsDeleted'),
      failed: t('auth:attachmentsBulkError'),
    }),
  },
])
