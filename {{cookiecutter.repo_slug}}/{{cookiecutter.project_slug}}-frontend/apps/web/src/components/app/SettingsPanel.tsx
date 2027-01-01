import { useId } from 'react'
import type React from 'react'

import { cn } from '@/lib/utils'

/** A titled, bordered part of a settings page: what it is above, its contents below, any form buttons along its foot.
 *  The profile's screens are built from these, as the admin's are from TablePanel. */
export function SettingsPanel({
  title,
  description,
  actions,
  footer,
  tone = 'default',
  className,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  footer?: React.ReactNode
  tone?: 'default' | 'danger'
  className?: string
  children?: React.ReactNode
}) {
  const heading = useId()
  return (
    <section
      aria-labelledby={heading}
      className={cn(
        'overflow-hidden border bg-card',
        tone === 'danger' ? 'border-destructive/50' : 'border-border',
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-strip px-5 py-4">
        <div className="flex min-w-0 grow flex-col gap-1">
          <h2
            id={heading}
            className={cn('font-heading text-sm font-semibold', tone === 'danger' && 'text-destructive')}
          >
            {title}
          </h2>
          {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 has-[[data-unfolded]]:contents">{actions}</div>
        )}
      </div>
      {children}
      {footer && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">{footer}</div>
      )}
    </section>
  )
}

/** A panel's padded body, for a form or a paragraph rather than a list of rows. */
export function SettingsPanelBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('flex flex-col gap-4 p-5', className)}>{children}</div>
}

/** A panel's list of rows, divided from each other. */
export function SettingsRows({ className, children }: { className?: string; children: React.ReactNode }) {
  return <ul className={cn('divide-y divide-border', className)}>{children}</ul>
}

/** One row: what it is on the left - its name, badges beside it, a muted line under it - and its value, control or
 *  actions on the right. */
export function SettingsRow({
  label,
  badges,
  description,
  children,
  as: Tag = 'li',
  className,
}: {
  label: React.ReactNode
  badges?: React.ReactNode
  description?: React.ReactNode
  children?: React.ReactNode
  as?: 'li' | 'div'
  className?: string
}) {
  return (
    <Tag className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4', className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
          {label}
          {badges}
        </div>
        {description && <div className="text-sm text-muted-foreground">{description}</div>}
      </div>
      {children !== undefined && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm has-[[data-unfolded]]:contents">
          {children}
        </div>
      )}
    </Tag>
  )
}
