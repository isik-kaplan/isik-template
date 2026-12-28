import { resource } from '@/components/app-admin/pages/resource'

import { mayChangeGroups, maySeePeople } from '@/lib/access'

export const groups = resource({
  list: 'groups',
  one: (api, id) => api.group(id),
  path: '/groups',
  see: maySeePeople,
  change: mayChangeGroups,
  named: (group) => group.name,
  words: (t) => ({
    title: t('auth:groupsTitle'),
    hint: t('auth:groupsHint'),
    empty: t('auth:groupsEmpty'),
    noMatches: t('auth:groupsNoMatches'),
    search: t('auth:groupsSearchPlaceholder'),
    back: t('auth:groupsBack'),
    create: t('auth:groupNew'),
  }),
})
