import { kind } from '@/components/app-admin/pages/resource'

import { maySeeAttachments } from '@/lib/access'

export const libraries = kind({
  one: async (api, key) => {
    const { data, response } = await api.attachmentLibraries()
    return { data: data?.find((library) => library.key === key), response }
  },
  path: '/libraries',
  see: maySeeAttachments,
  named: (library) => library.label,
  words: (t) => ({ back: t('auth:librariesBack') }),
})
