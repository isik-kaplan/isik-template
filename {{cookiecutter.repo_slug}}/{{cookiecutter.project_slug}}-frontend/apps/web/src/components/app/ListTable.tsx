import type React from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { Table } from '@/components/base/table'

/** A table inside a TablePanel, or `empty` said in its place when there are no rows. `empty` is required so it cannot be forgotten. */
export function ListTable({
  rows,
  empty,
  children,
}: {
  rows: number
  empty: React.ReactNode
  children: React.ReactNode
}) {
  if (rows === 0) {
    return <EmptyState>{empty}</EmptyState>
  }
  return <Table containerClassName="border-0">{children}</Table>
}
