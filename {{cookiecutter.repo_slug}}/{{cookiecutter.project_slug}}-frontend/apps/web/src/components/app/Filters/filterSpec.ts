// "No filter": not '', which is a select's nothing-chosen. Not in the client hook, so a server
// component gets the string rather than a client reference.
export const ANY = 'any'

export type FilterOption = { value: string; label: string }

/** The search params a page is handed - a repeated key arrives as a list. */
export type Asked = Record<string, string | string[] | undefined>

/** The values a parameter's control may offer, from the generated client. */
type ValueWord<T> =
  NonNullable<T> extends boolean ? 'true' | 'false' : NonNullable<T> extends string ? NonNullable<T> : string

/** The same, for a parameter that takes several. */
type ManyWord<T> = NonNullable<T> extends (infer Each extends string)[] ? Each : string

/** The server searches a picker offers rows from, named so a spec can cross from a server page to the client. */
export type RemoteSource = 'people' | 'groups' | 'labels'

/** What a several-values filter reads as, beside its options; without `none` and `some`, those two aren't offered. */
export type ManyWords = { these: string; none?: string; some?: string }

export type FilterSpec<Query> = {
  name: keyof Query & string
  label: string
  anyLabel: string
  options: FilterOption[]
  boolean?: true
  // Free text, a day, a row picked from a server search, several values at once, or the column a listing is sorted by:
  // none a select offers.
  kind?: 'search' | 'date' | 'remote' | 'many' | 'ordering'
  // The parameters beside a several-values filter's own: any or all of them, and whether there is one at all.
  match?: string
  presence?: string
  words?: ManyWords
  placeholder?: string
  source?: RemoteSource
  // What the held value reads as, so a picked row shows its name rather than its id.
  valueLabel?: string
}

/**
 * Controls typed against one endpoint's query, so an unaccepted filter is a compile error. Curried:
 * TypeScript infers no type argument once one is written out.
 */
export function filtersFor<Query>() {
  return {
    on<Name extends keyof Query & string>(spec: {
      name: Name
      label: string
      anyLabel: string
      options: { value: ValueWord<Query[Name]>; label: string }[]
    }): FilterSpec<Query> {
      return spec as FilterSpec<Query>
    },

    /** The same, for a parameter the API takes as a boolean. */
    boolean<Name extends keyof Query & string>(spec: {
      name: Name
      label: string
      anyLabel: string
      yes: string
      no: string
    }): FilterSpec<Query> {
      return {
        name: spec.name,
        label: spec.label,
        anyLabel: spec.anyLabel,
        options: [
          { value: 'true', label: spec.yes },
          { value: 'false', label: spec.no },
        ],
        boolean: true,
      }
    },

    /** A search box: whatever is typed goes to the API's `search`. */
    search<Name extends keyof Query & string>(spec: { name: Name; label: string; placeholder: string }) {
      return { ...spec, anyLabel: '', options: [], kind: 'search' } as FilterSpec<Query>
    },

    /** A day; a range is two of these, one for each end. */
    date<Name extends keyof Query & string>(spec: { name: Name; label: string }) {
      return { ...spec, anyLabel: '', options: [], kind: 'date' } as FilterSpec<Query>
    },

    /** A row picked by searching the server for it - never a select over one fetched page. */
    remote<Name extends keyof Query & string>(spec: {
      name: Name
      label: string
      anyLabel: string
      source: RemoteSource
      valueLabel?: string
    }) {
      return { ...spec, options: [], kind: 'remote' } as FilterSpec<Query>
    },

    /** Several values at once, any or all of them; with `presence`, also rows with none, or with whichever. The pair
     *  isik's `match_mode_filters()` declares, and a yes-or-no filter. */
    many<Name extends keyof Query & string, Match extends keyof Query & string, Presence extends keyof Query & string>(
      spec: {
        name: Name
        match: Match
        label: string
        anyLabel: string
        options: { value: ManyWord<Query[Name]>; label: string }[]
      } & (
        { presence: Presence; words: Required<ManyWords> } | { presence?: undefined; words: Pick<ManyWords, 'these'> }
      )
    ): FilterSpec<Query> {
      return { ...spec, kind: 'many' } as FilterSpec<Query>
    },

    /** The columns a listing may be sorted by, either way; its headers set it. It narrows nothing. */
    ordering<Name extends keyof Query & string>(spec: { name: Name; fields: string[] }) {
      const options = spec.fields.flatMap((field) => [field, `-${field}`]).map((value) => ({ value, label: value }))
      return { name: spec.name, label: '', anyLabel: '', options, kind: 'ordering' } as FilterSpec<Query>
    },
  }
}

/** Whether a spec narrows the rows, so an empty listing under it means "nothing matched". */
export function narrows<Query>(spec: FilterSpec<Query>): boolean {
  return spec.kind !== 'ordering'
}

/** Whether it is a day there is, as the API takes one: 2026-02-30 is not. */
function isDay(text: string): boolean {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null
  return day !== null && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text)
}

/** What a several-values filter sends: the values it offers, else whether there is one. */
function manyFrom<Query>(spec: FilterSpec<Query>, asked: Asked): Record<string, unknown> {
  const held = [asked[spec.name]].flat()
  const values = spec.options.map((option) => option.value).filter((value) => held.includes(value))
  if (values.length > 0) {
    const all = values.length > 1 && asked[spec.match!] === 'all'
    return { [spec.name]: values, ...(all ? { [spec.match!]: 'all' } : {}) }
  }
  const presence = spec.presence && asked[spec.presence]
  return presence === 'true' || presence === 'false' ? { [spec.presence!]: presence === 'true' } : {}
}

/** The address bar as the client's query; unknown values are dropped, so a hand-edited URL shows no error. */
export function queryFrom<Query>(specs: FilterSpec<Query>[], asked: Asked = {}): Query {
  return specs.reduce((query, spec) => {
    if (spec.kind === 'many') {
      return { ...query, ...manyFrom(spec, asked) }
    }
    const held = asked[spec.name]
    // Any text at all, for a box or a picker: the server says what matches.
    if (spec.kind === 'search' || spec.kind === 'remote') {
      const text = typeof held === 'string' ? held.trim() : ''
      return text ? { ...query, [spec.name]: text } : query
    }
    if (spec.kind === 'date') {
      return typeof held === 'string' && isDay(held) ? { ...query, [spec.name]: held } : query
    }
    if (!spec.options.some((option) => option.value === held)) {
      return query
    }
    return { ...query, [spec.name]: spec.boolean ? held === 'true' : held }
  }, {} as Query)
}
