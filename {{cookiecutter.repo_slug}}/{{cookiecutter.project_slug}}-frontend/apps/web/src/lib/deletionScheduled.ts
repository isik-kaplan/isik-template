/** Where asking to delete the account lands, signed out. */
export const DELETION_SCHEDULED_PATH = '/auth/deletion-scheduled'

/** The day in the address, spelled out in `language`; null for a missing one or any text that is not a date. */
export function deletionDay(on: string | undefined, language: string): string | null {
  // String(undefined) reads as no date at all, like any other text that is not one.
  const day = new Date(String(on))
  return Number.isNaN(day.getTime()) ? null : day.toLocaleDateString(language, { dateStyle: 'long' })
}
