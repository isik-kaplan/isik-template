import type React from 'react'

import { cn } from '@/lib/utils'

/** Something code said, titled and as it was said. */
export function Block({
  title,
  className,
  children,
}: {
  title: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm text-muted-foreground">{title}</h2>
      <pre
        className={cn(
          'overflow-auto border border-border bg-muted p-2 font-mono text-xs whitespace-pre-wrap',
          className
        )}
      >
        {children}
      </pre>
    </section>
  )
}
