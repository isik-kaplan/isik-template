import {
  type Asked,
  type FilterSpec as Spec,
  filtersFor as declare,
  pagedQueryFrom as paged,
} from '@isikk/core/listing'

export { ANY, type Asked, type FilterOption, narrowed, pageFrom, queryFrom } from '@isikk/core/listing'

/** Rows per page for every listing, never in the address bar. */
export const LISTING_PAGE_SIZE = 25

/** The server searches a picker offers rows from, named so a spec can cross from a server page to the client. */
export type RemoteSource = 'people' | 'groups' | 'labels'

/** What a several-values filter reads as, beside its options; without `none` and `some`, those two aren't offered. */
export type ManyWords = { these: string; none?: string; some?: string }

/** What this project's controls need of each kind of filter. */
type Looks = {
  one: { label: string; anyLabel: string }
  boolean: { label: string; anyLabel: string }
  many: { label: string; anyLabel: string; words: ManyWords; match: string }
  search: { label: string; placeholder?: string }
  // `valueLabel` is what the held value reads as, so a picked row shows its name rather than its id.
  remote: { label: string; anyLabel: string; source: RemoteSource; valueLabel?: string }
  date: { label: string }
  // Its headers say what each column is.
  ordering: { label?: undefined }
}

export type FilterSpec<Query> = Spec<Query, Looks>

/** Filters typed against one endpoint's query, so one it doesn't take is a compile error. */
export const filtersFor = <Query>() => declare<Query, Looks>()

/** A held value in its filter's own words, or as it is where the filter doesn't offer it. */
export const wordFor = <Query>(spec: FilterSpec<Query>, value: string): string =>
  ('options' in spec && spec.options.find((option) => option.value === value)?.label) || value

/** What a listing sends: its declared filters, the page asked for, and the one page size. */
export const pagedQueryFrom = <Query>(specs: FilterSpec<Query>[], asked?: Asked) =>
  paged(specs, asked, LISTING_PAGE_SIZE)
