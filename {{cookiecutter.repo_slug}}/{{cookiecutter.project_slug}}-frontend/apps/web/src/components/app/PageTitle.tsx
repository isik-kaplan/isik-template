import Link from 'next/link'

import type React from 'react'

/** A dashboard page's own heading: a way back above it, the record's state beside it, what can be done to it at its end. */
export function PageTitle({
  badge,
  back,
  actions,
  description,
  children,
}: {
  badge?: React.ReactNode
  // `label` names the destination: where it goes is the half a person cannot guess.
  back?: { href: string; label: string }
  actions?: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      {back && (
        <Link
          href={back.href}
          className="inline-flex w-fit items-center gap-1 py-1 text-sm text-primary-ink hover:underline"
        >
          <span aria-hidden="true">&larr;</span>
          {back.label}
        </Link>
      )}
      {/* Wraps rather than shrinks: a long name and two actions do not fit a phone on one line. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex grow flex-wrap items-center gap-2">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-xl">{children}</h1>
            {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
          </div>
          {badge}
        </div>
        {actions && <div className="flex flex-wrap items-start gap-2 has-[[data-unfolded]]:contents">{actions}</div>}
      </div>
    </div>
  )
}
