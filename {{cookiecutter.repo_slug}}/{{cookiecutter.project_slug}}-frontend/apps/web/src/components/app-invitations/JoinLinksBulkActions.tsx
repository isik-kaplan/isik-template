'use client'

import { bulkActs } from '@/components/app/act'

/** Shutting the picked join links for good. */
export const JoinLinksBulkActions = bulkActs([
  {
    name: 'join-links:revoke-picked',
    destructive: true,
    call: (api, ids, { key }) => api.revokeJoinLinks(ids, key),
    words: (t) => ({
      label: t('auth:joinLinksRevoke'),
      title: t('auth:joinLinksRevokeTitle'),
      hint: t('auth:joinLinksRevokeHint'),
      done: t('auth:joinLinksRevoked'),
      failed: t('auth:joinLinksBulkError'),
    }),
  },
])
