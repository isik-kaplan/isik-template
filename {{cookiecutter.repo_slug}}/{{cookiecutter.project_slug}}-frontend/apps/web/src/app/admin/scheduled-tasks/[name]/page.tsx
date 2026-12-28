import { HistoryTable } from '@/components/app-admin/HistoryTable'
import { ScheduleEditor } from '@/components/app-admin/ScheduleEditor'
import { ScheduledTaskActions } from '@/components/app-admin/ScheduledTaskActions'
import { detailPage } from '@/components/app-admin/pages/detailPage'
import { Block } from '@/components/app/Block'

import { mayRunScheduledTasks } from '@/lib/access'
import { scheduleLabel } from '@/lib/scheduledTasks'

import { scheduledTasks } from '../resource'

/** One scheduled task: what it does, when it runs, and who paused, moved or ran it, newest first. */
export default detailPage(scheduledTasks, {
  load: async ({ api, id }) => (await api.scheduledTaskHistory(id)).data?.results,
  hint: ({ row }) => row.description,
  actions: ({ me, row, etag }) =>
    mayRunScheduledTasks(me) && (
      <>
        {row.may.includes('reschedule') && <ScheduleEditor task={row} etag={etag} />}
        <ScheduledTaskActions task={row} />
      </>
    ),
  main: ({ t, language, row, more: events }) => (
    <>
      <HistoryTable events={events} t={t} language={language} />
      {row.last_error && (
        <Block title={t('auth:scheduledTasksLastError')} className="max-h-48">
          {row.last_error}
        </Block>
      )}
    </>
  ),
  fields: (show, { t }) => [
    show.code('name', t('auth:scheduledTasksRunsAs')),
    show.text(
      ({ effective }) =>
        scheduleLabel(effective, t) + (effective.paused ? ` · ${t('auth:scheduledTasksPausedBadge')}` : ''),
      t('auth:adminColumnSchedule')
    ),
  ],
})
