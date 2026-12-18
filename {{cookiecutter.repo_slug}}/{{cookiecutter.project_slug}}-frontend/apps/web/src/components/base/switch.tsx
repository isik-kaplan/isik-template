import type * as React from 'react'

import { cn } from '@/lib/utils'

/** An on/off toggle: a checkbox underneath, so a label, a form and a screen reader treat it as one, drawn as a
 *  sliding switch. */
function Switch({ className, ...props }: Omit<React.ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      data-slot="switch"
      className={cn(
        'relative h-5 w-9 shrink-0 cursor-pointer appearance-none border border-input bg-muted transition-colors outline-none before:absolute before:top-0.5 before:left-0.5 before:size-3.5 before:bg-muted-foreground before:transition-transform checked:border-primary checked:bg-primary checked:before:translate-x-4 checked:before:bg-primary-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

export { Switch }
