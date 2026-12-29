import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/** The square a list's row starts with, lit while the row is new. */
export function IconTile({
  icon: Icon,
  lit = false,
  className,
}: {
  icon: LucideIcon
  lit?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-9 shrink-0 items-center justify-center',
        lit ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
        className
      )}
    >
      <Icon className="size-4" />
    </span>
  )
}
