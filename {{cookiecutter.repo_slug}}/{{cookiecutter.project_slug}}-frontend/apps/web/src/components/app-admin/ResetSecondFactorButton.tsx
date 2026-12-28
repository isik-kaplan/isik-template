'use client'

import { act } from '@/components/app/act'

/** Removes this person's authenticator app, passkeys and recovery codes, for whoever manages accounts, after saying
 *  what that means. */
export const ResetSecondFactorButton = act({
  name: 'second-factor:reset',
  destructive: true,
  call: (api, { person }: { person: { id: string; name: string } }, { key }) => api.resetSecondFactor(person.id, key),
  words: (t, { person: { name } }) => ({
    label: t('auth:secondFactorReset'),
    ask: {
      title: t('auth:secondFactorResetTitle', { name }),
      hint: t('auth:secondFactorResetExplained'),
      confirm: t('auth:secondFactorResetConfirm'),
    },
    done: t('auth:secondFactorResetDone', { name }),
    failed: t('auth:secondFactorResetError'),
  }),
})
