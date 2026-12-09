// "No filter": not '', which is a select's nothing-chosen. Not in the client hook, so a server
// component gets the string rather than a client reference.
export const ANY = 'any'

export type FilterOption = { value: string; label: string }

/** The search params a page is handed - a repeated key arrives as a list. */
export type Asked = Record<string, string | string[] | undefined>

/** The values a parameter's control may offer, from the generated client. */
type ValueWord<T> =
  NonNullable<T> extends boolean ? 'true' | 'false' : NonNullable<T> extends string ? NonNullable<T> : string

/** The server searches a picker offers rows from, named so a spec can cross from a server page to the client. */
export type RemoteSource = 'people' | 'groups'

export type FilterSpec<Query> = {
  name: keyof Query & string
  label: string
  anyLabel: string
  options: FilterOption[]
  boolean?: true
  // Free text, a row picked from a server search, or the column a listing is sorted by: none a select offers.
  kind?: 'search' | 'remote' | 'ordering'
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

/** The address bar as the client's query; unknown values are dropped, so a hand-edited URL shows no error. */
export function queryFrom<Query>(specs: FilterSpec<Query>[], asked: Asked = {}): Query {
  return specs.reduce((query, spec) => {
    const held = asked[spec.name]
    // Any text at all, for a box or a picker: the server says what matches.
    if (spec.kind === 'search' || spec.kind === 'remote') {
      const text = typeof held === 'string' ? held.trim() : ''
      return text ? { ...query, [spec.name]: text } : query
    }
    if (!spec.options.some((option) => option.value === held)) {
      return query
    }
    return { ...query, [spec.name]: spec.boolean ? held === 'true' : held }
  }, {} as Query)
}
