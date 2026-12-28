import { resource } from '@/components/app-admin/pages/resource'

import { maySeeOneOffNotices, maySendOneOffNotices } from '@/lib/access'

export const announcements = resource({
  list: 'oneOffNotices',
  one: (api, id) => api.oneOffNotice(id),
  path: '/announcements',
  see: maySeeOneOffNotices,
  change: maySendOneOffNotices,
  named: (notice) => notice.title,
  words: (t) => ({
    title: t('auth:announcementsTitle'),
    hint: t('auth:announcementsHint'),
    empty: t('auth:announcementsEmpty'),
    noMatches: t('auth:announcementsNoMatches'),
    search: t('auth:announcementsSearchPlaceholder'),
    back: t('auth:announcementsBack'),
    create: t('auth:announcementNew'),
  }),
})
