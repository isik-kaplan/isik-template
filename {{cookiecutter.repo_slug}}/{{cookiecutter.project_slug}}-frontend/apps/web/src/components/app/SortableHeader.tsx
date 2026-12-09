'use client'

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

import { TableHead } from '@/components/base/table'

import { useFilterParams } from './Filters/useFilterParams'

/** A column header that sorts the listing on the server: by it, then the other way, then back to the default. */
export function SortableHeader({ field, label, name = 'ordering' }: { field: string; label: string; name?: string }) {
  const { held, show } = useFilterParams()
  const directions: Partial<Record<string, 'ascending' | 'descending'>> = {
    [field]: 'ascending',
    [`-${field}`]: 'descending',
  }
  const direction = directions[held(name)] ?? 'none'
  const next = { none: field, ascending: `-${field}`, descending: '' }[direction]
  const Icon = { none: ArrowUpDown, ascending: ArrowUp, descending: ArrowDown }[direction]

  return (
    <TableHead aria-sort={direction}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => show(name, next)}
      >
        {label}
        <Icon aria-hidden className={direction === 'none' ? 'size-3.5 opacity-40' : 'size-3.5'} />
      </button>
    </TableHead>
  )
}
