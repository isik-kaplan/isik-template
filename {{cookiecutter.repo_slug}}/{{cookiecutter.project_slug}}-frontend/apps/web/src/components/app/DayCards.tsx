'use client'

import type { ReactNode } from 'react'

import type { LucideIcon } from 'lucide-react'

import { IconTile } from '@/components/app/IconTile'

import { useDays } from '@/lib/useDays'
import { cn } from '@/lib/utils'

/** Rows already in order, in a card for each day they happened on; `children` draws one, given its time of day. */
export function DayCards<Row>({
  rows,
  at,
  children,
}: {
  rows: Row[]
  at: (row: Row) => string
  children: (row: Row, time: string) => ReactNode
}) {
  const { days, time } = useDays(rows, at)
  return days.map(({ day, heading, rows }) => (
    <section key={day} aria-label={heading} className="flex flex-col gap-2">
      <h2 className="font-heading text-sm font-semibold">{heading}</h2>
      <ul className="divide-y divide-border border border-border bg-card">
        {rows.map((row) => children(row, time(at(row))))}
      </ul>
    </section>
  ))
}

/** One thing that happened: a picture, lit where it asks to be seen, what it was, more on it, and when. */
export function EventRow({
  icon,
  lit,
  title,
  strong = false,
  at,
  when,
  compact = false,
  end,
  children,
}: {
  icon: LucideIcon
  lit: boolean
  title: ReactNode
  strong?: boolean
  at: string
  when: string
  /** Where there is no room for a column of times. */
  compact?: boolean
  end?: ReactNode
  children?: ReactNode
}) {
  const time = (
    <time dateTime={at} className="shrink-0 text-muted-foreground tabular-nums">
      {when}
    </time>
  )
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 text-sm">
      <IconTile icon={icon} lit={lit} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 break-words">
        <span className={cn(strong ? 'font-semibold' : 'font-medium')}>{title}</span>
        {children}
        {compact && time}
      </div>
      {!compact && time}
      {end}
    </li>
  )
}
