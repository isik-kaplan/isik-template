/** Where asking to delete the account lands, signed out. */
export const DELETION_SCHEDULED_PATH = '/auth/deletion-scheduled'

/** The moment in the address; null for a missing one or any text that is not a date. */
export function deletionMoment(on: string | undefined): string | null {
  // String(undefined) reads as no date at all, like any other text that is not one.
  return Number.isNaN(Date.parse(String(on))) ? null : String(on)
}
