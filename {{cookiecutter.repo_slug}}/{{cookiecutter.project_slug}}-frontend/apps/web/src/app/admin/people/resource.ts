import { resource } from '@/components/app-admin/pages/resource'

import { maySeePeople } from '@/lib/access'
import { personLabel } from '@/lib/names'

export const people = resource({
  list: 'users',
  one: (api, id) => api.user(id),
  path: '/people',
  see: maySeePeople,
  named: personLabel,
  words: (t) => ({
    title: t('auth:peopleTitle'),
    empty: t('auth:peopleEmpty'),
    noMatches: t('auth:peopleNoMatches'),
    back: t('auth:peopleBack'),
  }),
})
