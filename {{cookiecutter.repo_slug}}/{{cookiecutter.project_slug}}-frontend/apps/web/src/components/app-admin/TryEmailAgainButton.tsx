'use client'

import { act } from '@/components/app/act'

/** Has notices go by email again to somebody whose address was refused, for whoever manages accounts. */
export const TryEmailAgainButton = act({
  name: 'email:try-again',
  call: (api, { person }: { person: string }, { key }) => api.tryEmailAgain(person, key),
  words: (t) => ({
    label: t('auth:peopleEmailTryAgain'),
    done: t('auth:emailRefusedTried'),
    failed: t('auth:emailRefusedError'),
  }),
})
