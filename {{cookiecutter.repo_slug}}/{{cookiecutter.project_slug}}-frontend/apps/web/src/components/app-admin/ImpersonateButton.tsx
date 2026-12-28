'use client'

import { act } from '@/components/app/act'

type Asked = { person: { id: string; name: string }; appHref: string }

/** Signs the staff member in as this person, for support, after saying what that means: the person is told, and
 *  everything done meanwhile is recorded under the staff member's name. Lands on the app as them. */
export const ImpersonateButton = act({
  name: 'impersonation:start',
  call: (api, { person }: Asked, { key }) => api.startImpersonation(person.id, key),
  words: (t, { person: { name } }) => ({
    label: t('auth:impersonationStart', { name }),
    ask: {
      title: t('auth:impersonationStart', { name }),
      hint: t('auth:impersonationExplained', { name }),
      confirm: t('auth:impersonationConfirm'),
    },
    failed: t('auth:impersonationStartError'),
  }),
  next: ({ appHref }) => appHref,
  leaves: true,
})
