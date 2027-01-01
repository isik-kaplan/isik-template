import { useId } from 'react'
import type React from 'react'

/** A titled, bordered box for a table or list; what sits inside drops its own border. */
export function TablePanel({
  title,
  actions,
  children,
}: {
  title: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const heading = useId()
  return (
    <section aria-labelledby={heading} className="overflow-hidden border border-border bg-card">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border bg-strip px-4 py-2">
        <h2 id={heading} className="grow font-heading text-sm font-semibold">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  )
}
