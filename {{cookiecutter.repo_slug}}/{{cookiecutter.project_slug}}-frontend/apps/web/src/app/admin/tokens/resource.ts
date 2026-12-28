import { resource } from '@/components/app-admin/pages/resource'

import { maySeeEveryToken } from '@/lib/access'

export const tokens = resource({
  list: 'staffPersonalAccessTokens',
  one: (api, id) => api.staffPersonalAccessToken(id),
  path: '/tokens',
  see: maySeeEveryToken,
  named: (token) => token.name,
  words: (t) => ({
    title: t('auth:staffTokensTitle'),
    hint: t('auth:staffTokensHint'),
    empty: t('auth:staffTokensEmpty'),
    noMatches: t('auth:staffTokensNoMatches'),
    search: t('auth:staffTokensSearchPlaceholder'),
    back: t('auth:staffTokensBack'),
  }),
})
