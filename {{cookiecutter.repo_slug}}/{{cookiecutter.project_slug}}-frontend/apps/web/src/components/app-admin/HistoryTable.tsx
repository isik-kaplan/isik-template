import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableRow } from '@/components/base/table'

/** One row's history as the API's history endpoints give it. */
export type HistoryEvent = {
  event_id: string | number
  action: string
  changes?: unknown
  event_created_at: string
}

/** What happened to one row, newest first: what was done, which fields it changed, and when. */
export function HistoryTable({
  events,
  title,
  empty,
  actions,
  language,
}: {
  events: readonly HistoryEvent[]
  title: string
  empty: string
  // The action's label by its name (insert, update, delete); an action not named shows as it is.
  actions: Record<string, string>
  language: string
}) {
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
