import { resource } from '@/components/app-admin/pages/resource'

import { mayManagePeople, maySeePeople } from '@/lib/access'

/** What people are sorted by: a label never changes what somebody may do. */
export const labels = resource({
  list: 'labels',
  one: (api, id) => api.label(id),
  path: '/labels',
  see: maySeePeople,
  change: mayManagePeople,
  opens: mayManagePeople,
  named: (label) => label.name,
  words: (t) => ({
    title: t('auth:labelsTitle'),
    hint: t('auth:labelsHint'),
    empty: t('auth:labelsEmpty'),
    noMatches: t('auth:labelsNoMatches'),
    search: t('auth:labelsSearchPlaceholder'),
    back: t('auth:labelsBack'),
    create: t('auth:labelNew'),
  }),
})
