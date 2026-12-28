import { kind } from '@/components/app-admin/pages/resource'

import { maySeeNoticePolicies } from '@/lib/access'

export const noticeKinds = kind({
  one: (api, id) => api.noticeKindPolicy(id),
  path: '/notifications',
  see: maySeeNoticePolicies,
  named: (notice) => notice.label,
  words: (t) => ({ back: t('auth:noticeBack') }),
})
