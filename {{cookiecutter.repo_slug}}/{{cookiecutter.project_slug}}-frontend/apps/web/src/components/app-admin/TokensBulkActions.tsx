'use client'

import { bulkActs } from '@/components/app/act'

/** Revoking the picked tokens at once; each stops working there and then. */
export const TokensBulkActions = bulkActs([
  {
    name: 'staff-tokens:revoke-picked',
    destructive: true,
    call: (api, ids, { key }) => api.revokeStaffPersonalAccessTokens(ids, key),
    words: (t) => ({
      label: t('auth:staffTokensRevoke'),
      title: t('auth:staffTokensRevokeTitle'),
      hint: t('auth:staffTokensRevokeHint'),
      done: t('auth:staffTokensRevoked'),
      failed: t('auth:staffTokensRevokeError'),
    }),
  },
])
