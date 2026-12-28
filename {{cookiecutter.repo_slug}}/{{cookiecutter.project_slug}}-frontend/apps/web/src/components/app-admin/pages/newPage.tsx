import type React from 'react'

import { AdminPage } from '@/components/app-admin/AdminPage'

import type { Listing, Resource } from './resource'
import { type Visit, visit } from './visit'

/** The page that makes one of a resource, for whoever may: its form. */
export function newPage<const List extends Listing, One extends object>(
  of: Resource<List, One>,
  form: (page: Visit) => React.ReactNode | Promise<React.ReactNode>
) {
  return async function NewPage() {
    const page = await visit((me) => of.change?.(me))
    const { back: label, create, createHint } = of.words(page.t)
    const back = { href: of.path, label }
    return (
      <AdminPage title={create} description={createHint} back={back}>
        {await form(page)}
      </AdminPage>
    )
  }
}
