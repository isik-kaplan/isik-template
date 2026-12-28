import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { detailPage } from '@/components/app-admin/pages/detailPage'

import { supportSessions } from '../resource'

/** One time support signed in as somebody: who, as whom, from when to when, and what was recorded of it. */
export default detailPage(supportSessions, {
  load: async ({ api, id }) => (await api.supportSessionHistory(id)).data?.results,
  title: ({ t, row: { person } }) => t('auth:supportSessionTitle', { person }),
  main: ({ t, language, more: events }) => {
    const words = { insert: t('auth:supportSessionHistoryStarted') }
    return <HistoryTable events={events} words={words} t={t} language={language} />
  },
  fields: (show, { t }) => [
    show.person(({ user: id, person: name }) => ({ id, name }), t('auth:supportSessionsColumnPerson'), {
      strong: true,
    }),
    show.text('impersonator_label', t('auth:supportSessionsColumnBy')),
    show.moment('created_at', t('auth:supportSessionsColumnStarted')),
    show.moment('ended_at', t('auth:supportSessionsColumnEnded'), t('auth:adminSupportSessionsOngoing')),
  ],
})
