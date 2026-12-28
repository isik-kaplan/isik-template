'use client'

import { act } from '@/components/app/act'

/** Deletes a file nothing shows, after asking; isik refuses one something has come to show since. */
export const DeleteAttachmentButton = act({
  name: 'attachments:delete',
  variant: 'destructive',
  destructive: true,
  call: (api, { id }: { id: string; etag: string | null }, { headers }) => api.deleteAttachment(id, headers),
  version: ({ etag }) => etag,
  words: (t) => ({
    label: t('auth:attachmentDelete'),
    ask: { title: t('auth:attachmentDeleteTitle'), hint: t('auth:attachmentDeleteHint') },
    done: t('auth:attachmentDeleted'),
    failed: t('auth:attachmentDeleteError'),
  }),
  next: () => '/attachments',
  leaves: true,
})
