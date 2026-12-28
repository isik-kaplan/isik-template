import { notFound } from 'next/navigation'

import type React from 'react'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'
import type { Asked } from '@/components/app/Filters/filterSpec'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

import { type Field, type Fields, type Maybe, fieldsFor, shown } from './fields'
import type { Page } from './listing'
import type { Kind, Me } from './resource'
import { visit } from './visit'

export type Shown<Row, More> = Page<More> & { id: string; row: Row; etag: string | null }
type Part<Row, More> = (page: Shown<Row, More>) => React.ReactNode | Promise<React.ReactNode>

/** One row's own page from its declaration: its fields in a panel, and what goes beside, under or instead of it. */
export function detailPage<One extends object, More = undefined>(
  of: Omit<Kind<One>, 'named'> & { named: (row: never) => string },
  detail: {
    /** Who may open one, when not everybody who sees the list. */
    see?: (me: Me) => boolean
    /** Whatever else the page needs, once the row is there. */
    load?: (page: Omit<Shown<One, undefined>, 'more'>) => Promise<More>
    title?: Part<One, More>
    hint?: Part<One, More>
    badge?: Part<One, More>
    actions?: Part<One, More>
    fields?: (show: Fields<One>, page: Shown<One, More>) => Maybe<Field<One>>[]
    /** The page's main column, with the panel beside it. */
    main?: Part<One, More>
    /** Under the panel, where there is a main column. */
    aside?: Part<One, More>
    /** Under everything, or alone. */
    children?: Part<One, More>
  }
) {
  return async function DetailPage({
    params,
    searchParams,
  }: {
    params: Promise<Record<string, string>>
    searchParams?: Promise<Asked>
  }) {
    const visitor = await visit(detail.see ?? of.see)
    // Whatever the folder calls it: [id], [name] or [key].
    const id = decodeURIComponent(Object.values(await params)[0])
    const { data: row, response } = await of.one(visitor.api, id)
    if (!row) notFound()
    const found = { ...visitor, asked: (await searchParams) ?? {}, id, row, etag: etagOf(response) }
    const page: Shown<One, More> = { ...found, more: (await detail.load?.(found)) as More }
    const back = { href: of.path, label: of.words(visitor.t).back }
    const fields = detail.fields && shown(detail.fields(fieldsFor(visitor.language), page))
    const panel = fields && (
      <DetailPanel>
        {fields.map(({ label, cell }, at) => (
          <DetailRow key={at} label={label}>
            {cell(row)}
          </DetailRow>
        ))}
      </DetailPanel>
    )
    const aside = await detail.aside?.(page)

    return (
      <AdminPage
        title={(await detail.title?.(page)) ?? of.named(row as never)}
        description={await detail.hint?.(page)}
        back={back}
        badge={await detail.badge?.(page)}
        actions={await detail.actions?.(page)}
      >
        {detail.main ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-6">{await detail.main(page)}</div>
            {aside ? (
              <div className="flex flex-col gap-6">
                {panel}
                {aside}
              </div>
            ) : (
              panel
            )}
          </div>
        ) : (
          panel
        )}
        {await detail.children?.(page)}
      </AdminPage>
    )
  }
}
