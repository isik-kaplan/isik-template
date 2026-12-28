import { resource } from '@/components/app-admin/pages/resource'

import { maySeeSupportSessions } from '@/lib/access'

export const supportSessions = resource({
  list: 'everySupportSession',
  one: (api, id) => api.staffSupportSession(id),
  path: '/support-sessions',
  see: maySeeSupportSessions,
  words: (t) => ({
    title: t('auth:supportSessionsAdminTitle'),
    hint: t('auth:supportSessionsAdminHint'),
    empty: t('auth:supportSessionsAdminEmpty'),
    noMatches: t('auth:supportSessionsAdminNoMatches'),
    back: t('auth:supportSessionsBack'),
  }),
})
