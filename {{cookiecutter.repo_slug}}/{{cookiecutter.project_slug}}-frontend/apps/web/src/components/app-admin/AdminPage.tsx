import type React from 'react'

import { PageTitle } from '@/components/app/PageTitle'

/** An admin page inside the shell: its title, then what it holds. */
export function AdminPage({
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
    <div className="flex flex-col gap-6">
      <PageTitle description={description} back={back} badge={badge} actions={actions}>
        {title}
      </PageTitle>
      {children}
    </div>
  )
}
