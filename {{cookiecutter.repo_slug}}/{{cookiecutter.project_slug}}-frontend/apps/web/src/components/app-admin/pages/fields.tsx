import Link from 'next/link'

import type React from 'react'

import { Badge } from '@/components/base/badge'

import { cn } from '@/lib/utils'

/** One thing shown of a row: a column of a list, or a line of its own page. */
export type Field<Row> = {
  /** The API's name for it, which is also what a list sorts by. */
  name?: string
  label?: React.ReactNode
  className?: string
  /** The same, for its column's header. */
  head?: string
  cell: (row: Row) => React.ReactNode
}

/** Where a value comes from: the row's own field, or worked out from the row. */
type From<Row, Value> =
  { [Name in keyof Row]-?: Row[Name] extends Value ? Name : never }[keyof Row] | ((row: Row) => Value)

type Tag = { label: React.ReactNode; variant?: React.ComponentProps<typeof Badge>['variant'] }

export function RowLink({ strong, ...link }: React.ComponentProps<typeof Link> & { strong?: boolean }) {
  return <Link className={cn(strong && 'font-medium', 'hover:underline')} {...link} />
}

export type Fields<Row> = ReturnType<typeof fieldsFor<Row>>

/** The kinds of field there are, each with its one look; `pageOf` is where a row's own page is, for whoever may open
 *  it. Anything else is a field written out: `{ label, cell }`. */
export function fieldsFor<Row>(language: string, pageOf?: (row: Row) => string | false) {
  const read = <Value,>(from: From<Row, Value>) =>
    typeof from === 'function'
      ? { cell: from as (row: Row) => Value }
      : { name: String(from), cell: (row: Row) => row[from as keyof Row] as Value }
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium' })
  const moment = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  const exact = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'medium' })
  const dated =
    (format: Intl.DateTimeFormat) =>
    (from: From<Row, string | null | undefined>, label: string, none?: React.ReactNode): Field<Row> => {
      const { cell, ...field } = read(from)
      return {
        ...field,
        label,
        cell: (row) => {
          const at = cell(row)
          return at ? format.format(new Date(at)) : none
        },
      }
    }

  return {
    /** What a row goes by, leading to its own page, with whatever is said `under` it. */
    own: (
      from: From<Row, React.ReactNode>,
      label: string,
      { strong = true, wrap, under }: { strong?: boolean; wrap?: boolean; under?: (row: Row) => React.ReactNode } = {}
    ): Field<Row> => {
      const { cell, ...field } = read(from)
      const link = (row: Row) => {
        const page = pageOf?.(row)
        if (!page) return <span className="font-medium">{cell(row)}</span>
        return (
          <RowLink strong={strong} href={page}>
            {cell(row)}
          </RowLink>
        )
      }
      return {
        ...field,
        label,
        className: (wrap ?? !!under) ? 'whitespace-normal' : undefined,
        cell: (row) =>
          under ? (
            <div className="flex flex-col gap-0.5">
              {link(row)}
              {under(row)}
            </div>
          ) : (
            link(row)
          ),
      }
    },
    text: (from: From<Row, React.ReactNode>, label: string): Field<Row> => ({ ...read(from), label }),
    /** The same said more quietly, and as long as it likes with `wrap`. */
    note: (from: From<Row, React.ReactNode>, label: string, { wrap }: { wrap?: boolean } = {}): Field<Row> => ({
      ...read(from),
      label,
      className: cn(wrap && 'whitespace-normal', 'text-muted-foreground'),
    }),
    /** Something only code reads, such as a name or an id. */
    code: (from: From<Row, React.ReactNode>, label: string): Field<Row> => {
      const { cell, ...field } = read(from)
      return { ...field, label, cell: (row) => <span className="font-mono text-2xs break-all">{cell(row)}</span> }
    },
    day: dated(day),
    /** The day and the time. */
    moment: dated(moment),
    /** The same to the second. */
    exact: dated(exact),
    /** A day or a moment on its own, for a field that says more than when. */
    on: (iso: string) => day.format(new Date(iso)),
    at: (iso: string) => moment.format(new Date(iso)),
    badge: (from: From<Row, Tag>, label: string): Field<Row> => {
      const { cell, ...field } = read(from)
      return {
        ...field,
        label,
        cell: (row) => {
          const { label: tag, variant } = cell(row)
          return <Badge variant={variant}>{tag}</Badge>
        },
      }
    },
    /** Somebody, leading to their account, or `nobody`. */
    person: (
      from: (row: Row) => { id?: string | null; name?: React.ReactNode },
      label: string,
      { strong, nobody }: { strong?: boolean; nobody?: React.ReactNode } = {}
    ): Field<Row> => ({
      label,
      cell: (row) => {
        const { id, name } = from(row)
        if (!id) return nobody
        return (
          <RowLink strong={strong} href={`/people/${id}`}>
            {name}
          </RowLink>
        )
      },
    }),
  }
}

/** What isn't for this visitor is `false` in any list a page declares. */
export type Maybe<Item> = Item | false | null | undefined | ''
export const shown = <Item,>(items: Maybe<Item>[]) => items.filter((item): item is Item => !!item)
