import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableRow } from '@/components/base/table'

import type { Translate } from '@/i18n/config'

/** One row's history as the API's history endpoints give it. */
export type HistoryEvent = {
  event_id: string | number
  action: string
  changes?: unknown
  event_created_at: string
}

/** What happened to one row, newest first: what was done, which fields it changed, and when. */
export function HistoryTable({
  events = [],
  words = {},
  t,
  language,
}: {
  events?: readonly HistoryEvent[]
  /** The title, what is said for nothing, and each action by its name, where they aren't the usual ones. */
  words?: Record<string, string>
  t: Translate
  language: string
}) {
  // An action not named shows as it is.
  const { title, empty, ...actions }: Record<string, string> = {
    title: t('auth:adminHistoryTitle'),
    empty: t('auth:adminHistoryEmpty'),
    insert: t('auth:adminHistoryInsert'),
    update: t('auth:adminHistoryUpdate'),
    delete: t('auth:adminHistoryDelete'),
    ...words,
  }
  const when = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <TablePanel title={title}>
      <ListTable rows={events.length} empty={empty}>
        <TableBody>
          {events.map((event) => (
            <TableRow key={event.event_id}>
              <TableCell className="font-medium">{actions[event.action] ?? event.action}</TableCell>
              <TableCell className="text-muted-foreground">
                {Object.keys((event.changes ?? {}) as Record<string, unknown>).join(', ')}
              </TableCell>
              <TableCell className="text-right text-muted-foreground">
                {when.format(new Date(event.event_created_at))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ListTable>
    </TablePanel>
  )
}
