'use client'

import { bulkActs } from '@/components/app/act'

/** Withdrawing the picked pending invitations; every one or, refused for one, none. */
export const InvitationsBulkActions = bulkActs([
  {
    name: 'invitations:withdraw-picked',
    destructive: true,
    call: (api, ids, { key }) => api.withdrawInvitations(ids, key),
    words: (t) => ({
      label: t('auth:invitationsWithdraw'),
      title: t('auth:invitationsWithdrawTitle'),
      hint: t('auth:invitationsWithdrawHint'),
      done: t('auth:invitationsWithdrawn'),
      failed: t('auth:invitationsBulkError'),
    }),
  },
])
