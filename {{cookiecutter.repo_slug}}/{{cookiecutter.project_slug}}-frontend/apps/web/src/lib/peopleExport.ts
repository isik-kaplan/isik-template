import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type ColumnGroup = ApiType<'UserColumns'>['groups'][number]

/** What an export holds: the ticked fields in the order they were ticked, and the related data in numbered columns. */
export type Chosen = { columns: string[]; numbered: string[] }

export const TASK = 'people.export'
export const PREVIEWED = 5

/** A group's tickable fields: its columns, and each field of what somebody may have several of. */
export function fieldsOf(group: ColumnGroup): { key: string; label: string }[] {
  return group.columns.flatMap((column) => column.fields ?? [column])
}

/** The related data in a group that may be laid out in numbered columns. */
export function numberedIn(group: ColumnGroup): string[] {
  return group.columns.filter((column) => column.layouts?.includes('numbered')).map((column) => column.key)
}

/** What to ask the API for: data nothing is ticked of has no columns to number, and it refuses to number them. */
export function askedFor({ columns, numbered }: Chosen): Chosen {
  return { columns, numbered: numbered.filter((related) => columns.some((key) => key.startsWith(`${related}.`))) }
}

/** What a run was started with, less what is no longer offered; nothing once none of it is. */
export function chosenIn(input: unknown, groups: ColumnGroup[]): Chosen | null {
  const { columns = [], numbered = [] } = (input ?? {}) as Partial<Chosen>
  const offered = groups.flatMap(fieldsOf).map(({ key }) => key)
  const laid = groups.flatMap(numberedIn)
  const kept = columns.filter((key) => offered.includes(key))
  return kept.length > 0 ? { columns: kept, numbered: numbered.filter((key) => laid.includes(key)) } : null
}
