import { type NameRequirement, nameRequirement } from './nameRequirement'

export type NameField = 'first_name' | 'last_name' | 'username'

const FULL: readonly NameField[] = ['first_name', 'last_name']

// The backend's apps/users/names.py, in the order a form asks for them.
const OFFERED: Record<NameRequirement, readonly NameField[]> = {
  full_only: FULL,
  full_and_username: [...FULL, 'username'],
  full_with_optional_username: [...FULL, 'username'],
  username_with_optional_full: ['username', ...FULL],
  username_only: ['username'],
}

/** The names a signup may carry at all. */
export function offeredNames(requirement = nameRequirement()): readonly NameField[] {
  return OFFERED[requirement]
}

// Where the handle is required: only there does every account made since have one to log in with.
const HANDLE_LOGS_IN: readonly NameRequirement[] = ['full_and_username', 'username_with_optional_full', 'username_only']

export function handleLogsIn(requirement = nameRequirement()): boolean {
  return HANDLE_LOGS_IN.includes(requirement)
}

/** Only the offered names, so a name this project never asks for is never sent. */
export function offeredValues(values: Record<NameField, string>, requirement = nameRequirement()) {
  return Object.fromEntries(offeredNames(requirement).map((name) => [name, values[name]])) as Partial<
    Record<NameField, string>
  >
}

{% if cookiecutter.profile_photo != "excluded" %}/** The backend's label(): name, then handle, then address. */
export function personLabel(person: {
  first_name?: string
  last_name?: string
  username?: string | null
  email: string
}): string {
  return `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim() || person.username || person.email
}

{% endif %}/** The names a person may still change: every offered one, but a handle only while they have none. */
export function editableNames(person: { username?: string | null }, requirement = nameRequirement()) {
  return offeredNames(requirement).filter((name) => name !== 'username' || !person.username)
}
