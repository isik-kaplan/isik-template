import type React from 'react'

/** A page of its own to read, as a sheet of paper on the canvas, with `bar` along its top edge. */
export function LegalPaper({
  bar,
  title,
  subtitle,
  children,
}: {
  bar?: React.ReactNode
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-lg border border-border bg-card text-card-foreground shadow-xl">
      {bar}
      <div className="px-5 py-10 sm:px-12 sm:py-14 lg:px-24">
        <header className="mb-9">
          <h1 className="text-3xl font-bold text-balance sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
        </header>
        {children}
      </div>
    </div>
  )
}
