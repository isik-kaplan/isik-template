import type React from 'react'

import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, type FilterSpec, filtersFor, narrowed, pagedQueryFrom } from '@/components/app/Filters/filterSpec'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'

import { personLabel } from '@/lib/names'

import type { Api } from '@{{ cookiecutter.repo_slug }}/api'

import { RowTable } from './RowTable'
import { type Field, type Fields, type Maybe, fieldsFor, shown } from './fields'
import { type Listing, type Me, type QueryOf, type RowOf, type Rows, keyOf } from './resource'
import type { Visit } from './visit'

/** The filters a listing may have, those every one words alike already worded. */
function filtersOf<Query>({ api, t, asked }: Visit & { asked: Asked }, placeholder?: string) {
  const by = filtersFor<Query>()
  type Name = keyof Query & string
  return {
    ...by,
    search: () => by.search({ name: 'search' as Name, label: t('auth:adminSearch'), placeholder }),
    /** Somebody, found by searching for them. */
    person: async (name: Name, label: string) => {
      const held = asked[name]
      // The picked person's name, so the filter reads as a person rather than an id.
      const person = typeof held === 'string' && held ? (await api.user(held)).data : undefined
      const valueLabel = person && personLabel(person)
      return by.remote({ name, label, anyLabel: t('auth:adminAnyone'), source: 'people', valueLabel })
    },
  }
}

/** Who asks, for what, and whatever else the page read. */
export type Page<More> = Visit & { asked: Asked; more: More }
type Read<List extends Listing, More> = Page<More> & { specs: FilterSpec<QueryOf<List>>[] }

type Filters<Query> = Maybe<FilterSpec<Query> | Promise<FilterSpec<Query>>>[]

/** The fields the server sorts by, each said once: a header sorts either way. */
type SortOf<Query> = Query extends { ordering?: infer Term extends string } ? Exclude<Term, `-${string}`> : never

export type ListingOptions<List extends Listing, More> = {
  filters?: (
    by: ReturnType<typeof filtersOf<QueryOf<List>>>,
    page: Page<More>
  ) => Filters<QueryOf<List>> | Promise<Filters<QueryOf<List>>>
  /** What it can be sorted by: a field of this name sorts from its header. */
  sort?: SortOf<QueryOf<List>>[]
  fields: (show: Fields<RowOf<List>>, page: Read<List, More>) => Maybe<Field<RowOf<List>>>[]
  /** What may be done to several rows at once. */
  bulk?: {
    may: (me: Me) => boolean
    /** The rows it applies to: all of them, unless told. */
    only?: (row: RowOf<List>) => boolean
    acts: (page: Read<List, More>) => React.ReactNode
  }
}

/** A page of rows as the address bar asks for it: its filters, its table and the links to its other pages. `where`
 *  holds it to some of them, `pageOf` is where a row's own page is. */
export async function listing<const List extends Listing, More>(
  of: Rows<List>,
  page: Page<More>,
  options: ListingOptions<List, More>,
  { where, pageOf }: { where?: Partial<QueryOf<List>>; pageOf?: (row: RowOf<List>) => string | false } = {}
) {
  const { api, me, t, language, asked } = page
  const words = of.words(t)
  const { sort, bulk } = options
  const specs = shown(await Promise.all((await options.filters?.(filtersOf(page, words.search), page)) ?? []))
  if (sort) specs.push(filtersFor<QueryOf<List>>().ordering({ name: 'ordering' as never, fields: sort }))
  const read = api[of.list] as (query: QueryOf<List>) => ReturnType<Api[List]>
  // Called on the client, whose methods need it as `this`.
  const { data } = await read.call(api, { ...pagedQueryFrom(specs, asked), ...where })
  const rows: RowOf<List>[] = data?.results ?? []
  const found = { ...page, specs }

  return {
    ...found,
    rows,
    /** Whether the server answered with rows at all, even none. */
    answered: data !== undefined,
    body: (
      <>
        {specs.length > 0 && <ResourceFilters specs={specs} />}
        <TablePanel title={words.title}>
          <RowTable
            rows={rows}
            keyOf={keyOf}
            fields={options.fields(fieldsFor(language, pageOf), found)}
            empty={(narrowed(specs, asked) && words.noMatches) || words.empty}
            sort={sort}
            pick={bulk?.may(me) && { only: bulk.only, named: of.named, acts: bulk.acts(found) }}
            t={t}
          />
        </TablePanel>
        {/* Awaited rather than nested as an element: an async element only renders under a server renderer. */}
        {await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })}
      </>
    ),
  }
}
