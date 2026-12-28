import { listPage } from '@/components/app-admin/pages/listPage'

import { supportSessions } from './resource'

/** Every time support signed in as somebody, newest first, for staff to review. */
export default listPage(supportSessions, {
  filters: (by, { t }) => [
    by.person('user', t('auth:supportSessionsPersonFilter')),
    by.person('impersonator', t('auth:supportSessionsByFilter')),
  ],
  fields: (show, { t }) => [
    show.person(({ user: id, person: name }) => ({ id, name }), t('auth:supportSessionsColumnPerson'), {
      strong: true,
    }),
    show.text('impersonator_label', t('auth:supportSessionsColumnBy')),
    show.own(({ created_at }) => show.at(created_at), t('auth:supportSessionsColumnStarted'), { strong: false }),
    show.moment('ended_at', t('auth:supportSessionsColumnEnded'), t('auth:adminSupportSessionsOngoing')),
  ],
})
