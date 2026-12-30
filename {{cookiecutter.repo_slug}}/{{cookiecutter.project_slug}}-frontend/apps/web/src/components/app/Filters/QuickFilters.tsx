'use client'

import { cn } from '@/lib/utils'

import { useFilterParams } from './useFilterParams'

export type QuickFilter = {
  label: string
  count?: number
  /** What the address bar holds while this one is chosen; nothing for the one that shows everything. */
  holds: Record<string, string>
}

/** A listing's most used ways to narrow it, one at a time, each saying how many it would show. */
export function QuickFilters({ label, filters }: { label: string; filters: QuickFilter[] }) {
  const { heldAll, showAll } = useFilterParams()
  const names = [...new Set(filters.flatMap(({ holds }) => Object.keys(holds)))]
  const nothing = Object.fromEntries(names.map((name) => [name, '']))

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {filters.map(({ label, count, holds }) => {
        const chosen = names.every((name) => heldAll(name).join() === (holds[name] ?? ''))
        return (
          <button
            key={label}
            type="button"
            aria-pressed={chosen}
            onClick={() => showAll({ ...nothing, ...holds })}
            className={cn(
              'flex h-9 cursor-pointer items-center gap-2 border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
              chosen ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted'
            )}
          >
            {label}
            {count !== undefined && (
              <span className={cn('tabular-nums', chosen ? 'opacity-80' : 'text-muted-foreground')}>{count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
