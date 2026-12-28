import Link from 'next/link'

import type React from 'react'

import { AdminPage } from '@/components/app-admin/AdminPage'
import type { Asked } from '@/components/app/Filters/filterSpec'
import { Button } from '@/components/base/button'

import { type ListingOptions, type Page, listing } from './listing'
import { type Listing, type Resource, type RowOf, keyOf } from './resource'
import { type Visit, visit } from './visit'

type Listed<List extends Listing, More> = Awaited<ReturnType<typeof listing<List, More>>>

/** A resource's list from its declaration. What isn't for this visitor is `false` in any of its lists. */
export function listPage<const List extends Listing, One extends object, More = undefined>(
  of: Resource<List, One>,
  {
    load,
    actions,
    above,
    ...options
  }: ListingOptions<List, More> & {
    /** Whatever else the page needs, read before its filters are made. */
    load?: (page: Visit & { asked: Asked }) => Promise<More>
    /** Beside the title, before the button for a new one. */
    actions?: (page: Listed<List, More>) => React.ReactNode
    /** Between the title and the filters. */
    above?: (page: Listed<List, More>) => React.ReactNode
  }
) {
  return async function ListPage({ searchParams }: { searchParams: Promise<Asked> }) {
    const visitor = { ...(await visit(of.see)), asked: await searchParams }
    const { me, t } = visitor
    const words = of.words(t)
    const page: Page<More> = { ...visitor, more: (await load?.(visitor)) as More }
    const opens = of.opens?.(me) ?? true
    const pageOf = (row: RowOf<List>) => opens && `${of.path}/${encodeURIComponent(keyOf(row))}`
    const listed = await listing(of, page, options, { pageOf })

    return (
      <AdminPage
        title={words.title}
        description={words.hint}
        actions={
          <>
            {actions?.(listed)}
            {of.change?.(me) && words.create && (
              <Button render={<Link href={`${of.path}/new`} />}>{words.create}</Button>
            )}
          </>
        }
      >
        {above?.(listed)}
        {listed.body}
      </AdminPage>
    )
  }
}
