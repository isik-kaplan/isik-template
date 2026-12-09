import type React from 'react'

/** An AdminPage that renders what it was handed and nothing of its own, for the admin's page tests. */
export function TestAdminPage({
  title,
  description,
  back,
  badge,
  actions,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  back?: { href: string; label: string }
  badge?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <main>
      <h1>{title}</h1>
      {description && <p data-testid="description">{description}</p>}
      {back && <a href={back.href}>{back.label}</a>}
      {badge}
      {actions}
      {children}
    </main>
  )
}
