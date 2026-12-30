'use client'

import { act } from '@/components/app/act'

/** Revokes somebody's token, for whoever manages accounts; it stops working at once. Leaves for `gone` if given:
 *  the token's own page, read again, would find nothing. */
export const RevokeTokenButton = act({
  name: 'staff-tokens:revoke',
  call: (api, { id }: { id: string; gone?: string }, { key }) => api.revokeStaffPersonalAccessToken(id, key),
  destructive: true,
  words: (t) => ({
    label: t('auth:staffTokensRevoke'),
    ask: { title: t('auth:staffTokenRevokeTitle'), hint: t('auth:staffTokenRevokeHint') },
    done: t('auth:staffTokensRevoked'),
    failed: t('auth:staffTokensRevokeError'),
  }),
  next: ({ gone }) => gone,
})
