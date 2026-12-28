import { resource } from '@/components/app-admin/pages/resource'

import { maySeeStoreEvents } from '@/lib/access'

export const storeEvents = resource({
  list: 'storeEvents',
  one: (api, id) => api.storeEvent(id),
  path: '/store-events',
  see: maySeeStoreEvents,
  words: (t) => ({
    title: t('auth:storeEventsTitle'),
    hint: t('auth:storeEventsHint'),
    empty: t('auth:storeEventsEmpty'),
    noMatches: t('auth:storeEventsNoMatches'),
    search: t('auth:storeEventsSearchPlaceholder'),
    back: t('auth:storeEventsBack'),
  }),
})
