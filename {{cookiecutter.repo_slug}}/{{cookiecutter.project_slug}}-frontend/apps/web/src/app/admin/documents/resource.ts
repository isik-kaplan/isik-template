import { kind } from '@/components/app-admin/pages/resource'

import { maySeeDocuments } from '@/lib/access'

export const documentVersions = kind({
  one: (api, id) => api.documentVersion(id),
  path: '/documents',
  see: maySeeDocuments,
  words: (t) => ({ back: t('auth:documentsBack') }),
})
