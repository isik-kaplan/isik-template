import { narrows, queryFrom } from './filterSpec'
import type { Asked, FilterSpec } from './filterSpec'

/** Rows per page for every listing, never in the address bar. */
export const LISTING_PAGE_SIZE = 25

/** Which page the address bar asks for. Anything that is not a page number is the first one. */
export function pageFrom(asked: Asked = {}): number {
  const page = Number(asked.page)
  return Number.isInteger(page) && page > 0 ? page : 1
}

/** What a listing sends: its declared filters, the page asked for, and the one page size. */
export function pagedQueryFrom<Query>(
  specs: FilterSpec<Query>[],
  asked: Asked = {}
): Query & { page: number; page_size: number } {
  return { ...queryFrom(specs, asked), page: pageFrom(asked), page_size: LISTING_PAGE_SIZE }
}

/**
 * What a listing says in place of its rows: none at all, or none matching a filter the address bar holds. Both
 * come translated, since the catalog parser can't read a key held in a variable.
 */
export function emptyLine<Query>(specs: FilterSpec<Query>[], asked: Asked, empty: string, noMatches: string): string {
  return Object.keys(queryFrom(specs.filter(narrows), asked) as object).length > 0 ? noMatches : empty
}
