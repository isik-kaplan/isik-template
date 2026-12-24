import type * as React from 'react'

import { cn } from '@/lib/utils'

const errorId = (field: string) => `${field}-error`

/** What a form was refused for, read out as it appears. `field` is the id of the field it is about, which takes
 *  `refusedBy`; without one it is about the whole form. */
export function FieldError({
  field,
  className,
  children,
}: {
  field?: string
  className?: string
  children?: React.ReactNode
}) {
  if (!children) return null
  return (
    <p id={field && errorId(field)} role="alert" className={cn('text-sm text-destructive', className)}>
      {children}
    </p>
  )
}

/** What ties a field to its `FieldError`: invalid and described by it while there is one, besides its hint's id. */
export function refusedBy(field: string, error: unknown, hint?: string) {
  if (!error) return { 'aria-describedby': hint }
  return { 'aria-invalid': true, 'aria-describedby': hint ? `${hint} ${errorId(field)}` : errorId(field) }
}
