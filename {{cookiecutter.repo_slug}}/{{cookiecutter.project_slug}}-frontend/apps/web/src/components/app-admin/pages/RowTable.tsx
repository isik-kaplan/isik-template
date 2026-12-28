import type React from 'react'

import { BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import { ListTable } from '@/components/app/ListTable'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import type { Translate } from '@/i18n/config'

import { type Field, type Maybe, shown } from './fields'

/** Which rows may be picked, and what may be done to those that are. */
export type Pick<Row> = {
  /** The rows it applies to: all of them, unless told. */
  only?: (row: Row) => boolean
  named: (row: Row) => string
  acts: React.ReactNode
}

/** Rows as a table, a column for each field, or `empty` said in its place. A field named in `sort` sorts from its
 *  header; with `pick`, rows are picked for a bulk action. */
export function RowTable<Row>({
  rows,
  keyOf,
  fields: declared,
  empty,
  sort,
  pick,
  t,
}: {
  rows: Row[]
  keyOf: (row: Row) => string
  fields: Maybe<Field<Row>>[]
  empty: string
  sort?: string[]
  pick?: Pick<Row> | false
  t: Translate
}) {
  const fields = shown(declared)
  // Rows that speak for themselves have no header.
  const headed = pick || fields.some(({ label }) => label)
  const pickable = rows.filter((pick && pick.only) || (() => true))

  const table = (
    <ListTable rows={rows.length} empty={empty}>
      {headed && (
        <TableHeader>
          <TableRow>
            {pick && (
              <TableHead className="w-8">
                <SelectAllBox label={t('auth:adminSelectAll')} />
              </TableHead>
            )}
            {fields.map(({ name, label, head }, at) =>
              name && sort?.includes(name) ? (
                <SortableHeader key={at} field={name} label={label as string} />
              ) : (
                <TableHead key={at} className={head}>
                  {label}
                </TableHead>
              )
            )}
          </TableRow>
        </TableHeader>
      )}
      <TableBody>
        {rows.map((row) => (
          <TableRow key={keyOf(row)}>
            {pick && (
              <TableCell>
                {pickable.includes(row) && (
                  <RowBox id={keyOf(row)} label={t('auth:adminSelectRow', { name: pick.named(row) })} />
                )}
              </TableCell>
            )}
            {fields.map(({ className, cell }, at) => (
              <TableCell key={at} className={className}>
                {cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </ListTable>
  )
  if (!pick) return table
  return (
    <BulkSelection ids={pickable.map(keyOf)}>
      {pick.acts}
      {table}
    </BulkSelection>
  )
}
