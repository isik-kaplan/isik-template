'use client'

import { useRouter } from 'next/navigation'

import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import { type IdempotencyKey, idempotencyKey } from '@isikk/core'
import { useIdempotencyKey } from '@isikk/core/hooks'

type Result = { response?: Response; error?: unknown }

/** A bulk action's run: `call` on the picked ids, told as `success` or `failure`, then the page read again. Resumes
 *  on the way back from a proof, with the ids picked then. */
export function useBulkAct(
  name: string,
  call: (ids: string[], key: IdempotencyKey) => Promise<Result>,
  { success, failure }: { success: string; failure: string }
) {
  const router = useRouter()
  const { submit } = useAPISubmit()
  const keys = useIdempotencyKey()
  return useResumableAct(name, (ids: string[]) =>
    submit(() => call(ids, keys.keyFor(ids)), {
      success,
      failure,
      onSuccess: () => {
        keys.used()
        router.refresh()
      },
    })
  )
}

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
