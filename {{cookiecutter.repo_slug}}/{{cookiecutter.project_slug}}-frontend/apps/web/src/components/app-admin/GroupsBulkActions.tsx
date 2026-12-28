'use client'

import { bulkActs } from '@/components/app/act'

/** Deleting the picked groups, and with them what they gave their members. */
export const GroupsBulkActions = bulkActs([
  {
    name: 'groups:delete-picked',
    destructive: true,
    call: (api, ids, { key }) => api.deleteGroups(ids, key),
    words: (t) => ({
      label: t('auth:groupsDelete'),
      title: t('auth:groupsDeleteTitle'),
      hint: t('auth:groupsDeleteHint'),
      done: t('auth:groupsDeleted'),
      failed: t('auth:groupsBulkError'),
    }),
  },
])
