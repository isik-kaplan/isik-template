import type { Translate } from '@/i18n/config'

import type { Api, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type Me = ApiType<'User'>

/** The client's methods that answer a page of rows, whose query and rows type everything declared about them. */
export type Listing = {
  [Name in keyof Api]: Api[Name] extends (query?: never) => Promise<{ data?: { results: unknown[] } }> ? Name : never
}[keyof Api]
export type QueryOf<List extends Listing> = NonNullable<Parameters<Api[List]>[0]>
export type RowOf<List extends Listing> = NonNullable<Awaited<ReturnType<Api[List]>>['data']>['results'][number]

type RowsWords = {
  title: string
  empty: string
  /** Said instead when filters hide every row; without filters there is no need. */
  noMatches?: string
  /** What the search box looks through. */
  search?: string
}

/** Rows of one kind, wherever they are listed. */
export type Rows<List extends Listing> = {
  /** The client's method for a page of them. */
  list: List
  named: (row: RowOf<List>) => string
  words: (t: Translate) => RowsWords
}

/** Rows with a page of their own. */
type Paged<One extends object> = {
  /** The client's answer for one of them. */
  one: (api: Api, id: string) => Promise<{ data?: One; response: Response }>
  path: string
  /** Who may see them. */
  see: (me: Me) => boolean
}
export type Kind<One extends object> = Paged<One> & {
  named: (row: One) => string
  words: (t: Translate) => { back: string }
}

export type Resource<List extends Listing, One extends object> = Omit<Rows<List>, 'words'> &
  Paged<One> & {
    /** Who may make and change them. */
    change?: (me: Me) => boolean
    /** Who a row leads on to its own page, when not everybody who sees the list. */
    opens?: (me: Me) => boolean
    words: (t: Translate) => RowsWords & {
      hint?: string
      /** The way back to the list from one. */
      back: string
      /** A new one, for `change` to make at `/new`. */
      create?: string
      createHint?: string
    }
  }

/** What a row goes by in an address. */
export const keyOf = (row: object) => (row as { id: string }).id

/** `named` may be left out where nothing calls a row by name: a page with a title of its own, a list nothing is
 *  picked from. */
type Described<Whole extends { named: unknown }> = Omit<Whole, 'named'> & Partial<Pick<Whole, 'named'>>

/** What a kind of row is, said once for its list, its own page and the page that makes one. */
export const resource = <const List extends Listing, One extends object>(
  described: Described<Resource<List, One>>
): Resource<List, One> => ({ named: keyOf, ...described })
/** The same for rows with pages of their own that aren't listed a page at a time. */
export const kind = <One extends object>(described: Described<Kind<One>>): Kind<One> => ({ named: keyOf, ...described })
/** The same for rows with none, listed on another's page. */
export const rowsOf = <const List extends Listing>(described: Described<Rows<List>>): Rows<List> => ({
  named: keyOf,
  ...described,
})
