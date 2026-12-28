import { resource } from '@/components/app-admin/pages/resource'

import { mayChangeSiteSettings, maySeeSiteSettings } from '@/lib/access'

export const emailDomainLists = resource({
  list: 'emailDomainLists',
  one: (api, id) => api.emailDomainList(id),
  path: '/email-domains',
  see: maySeeSiteSettings,
  change: mayChangeSiteSettings,
  opens: mayChangeSiteSettings,
  named: (list) => list.name,
  words: (t) => ({
    title: t('auth:emailDomainsTitle'),
    hint: t('auth:emailDomainsPageHint'),
    empty: t('auth:emailDomainsEmpty'),
    noMatches: t('auth:emailDomainsNoMatches'),
    search: t('auth:emailDomainsSearchPlaceholder'),
    back: t('auth:emailDomainsBack'),
    create: t('auth:emailDomainsNew'),
  }),
})
