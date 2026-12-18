import GATED from './gated.json'

/** What the backend asks a fresh proof of who's acting before: each operation, as `METHOD path`, with null for the
 *  whole of it or the fields whose presence in the body makes it one. Kept to the API document by check-gated.mjs. */
export const GATED_OPERATIONS: Readonly<Record<string, readonly string[] | null>> = GATED

/** Whether `operation` with `body` is one the backend gates. */
export function isGated(operation: string, body: unknown): boolean {
  if (!Object.prototype.hasOwnProperty.call(GATED_OPERATIONS, operation)) return false
  const fields = GATED_OPERATIONS[operation]
  if (fields === null) return true
  return (
    typeof body === 'object' &&
    body !== null &&
    fields.some((field) => Object.prototype.hasOwnProperty.call(body, field))
  )
}
