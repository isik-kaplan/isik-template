'use client'

import { act } from '@/components/app/act'

/** Withdraws an unanswered invitation; its link stops working at once. */
export const WithdrawInvitationButton = act({
  name: 'invitations:withdraw',
  call: (api, { id }: { id: string }, { headers }) => api.withdrawInvitation(id, headers),
  destructive: true,
  version: () => '*',
  words: (t) => ({
    label: t('auth:invitationWithdraw'),
    ask: { title: t('auth:invitationWithdrawTitle'), hint: t('auth:invitationWithdrawHint') },
    done: t('auth:invitationWithdrawn'),
    failed: t('auth:invitationWithdrawError'),
  }),
})
