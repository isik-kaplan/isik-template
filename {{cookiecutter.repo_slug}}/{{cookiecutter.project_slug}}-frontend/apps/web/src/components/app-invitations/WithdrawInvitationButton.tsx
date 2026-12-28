'use client'

import { act } from '@/components/app/act'

/** Withdraws an unanswered invitation; its link stops working at once. */
export const WithdrawInvitationButton = act({
  name: 'invitations:withdraw',
  call: (api, { id }: { id: string }, { headers }) => api.withdrawInvitation(id, headers),
  version: () => '*',
  words: (t) => ({
    label: t('auth:invitationWithdraw'),
    done: t('auth:invitationWithdrawn'),
    failed: t('auth:invitationWithdrawError'),
  }),
})
