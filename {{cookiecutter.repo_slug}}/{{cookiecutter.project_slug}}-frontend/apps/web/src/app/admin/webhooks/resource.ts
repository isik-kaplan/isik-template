import { resource } from '@/components/app-admin/pages/resource'

import { maySeeEveryWebhook } from '@/lib/access'

export const webhooks = resource({
  list: 'staffWebhookEndpoints',
  one: (api, id) => api.staffWebhookEndpoint(id),
  path: '/webhooks',
  see: maySeeEveryWebhook,
  named: (endpoint) => endpoint.url,
  words: (t) => ({
    title: t('auth:staffWebhooksTitle'),
    hint: t('auth:staffWebhooksHint'),
    empty: t('auth:staffWebhooksEmpty'),
    noMatches: t('auth:staffWebhooksNoMatches'),
    search: t('auth:staffWebhooksSearchPlaceholder'),
    back: t('auth:staffWebhooksBack'),
  }),
})
