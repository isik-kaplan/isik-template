import { type IdempotencyKey, idempotencyKey } from '@isikk/core'

type Result = { response?: Response; error?: unknown }

/** One call per id, for an act with no bulk endpoint: every one runs, and the first refused answers for them all.
 *  None picked that it applies to is no failure: there was nothing to do. */
export async function eachOf(
  ids: string[],
  key: IdempotencyKey,
  call: (id: string, key: IdempotencyKey) => Promise<Result>
): Promise<Result> {
  const results = await Promise.all(ids.map((id) => call(id, idempotencyKey(`${key}-${id}`)['Idempotency-Key'])))
  return (
    results.find((result) => !result.response?.ok) ?? results[0] ?? { response: new Response(null, { status: 204 }) }
  )
}
