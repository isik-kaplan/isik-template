import type React from 'react'

import { cn } from '@/lib/utils'

/** A record's fields as divided rows in a bordered box, the detail page's counterpart to TablePanel. */
export function DetailPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('divide-y divide-border border border-border bg-card', className)}>{children}</div>
}

export function DetailRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm">{children}</span>
    </div>
  )
}
