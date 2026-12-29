'use client'

import { useWhen } from '@/lib/useDays'
import { HERE } from '@/lib/when'

/** A moment in the reader's own time zone, for a page the server writes. `said` is a sentence with HERE in it. */
export function When({
  at,
  as = 'moment',
  said = HERE,
}: {
  /** None only for a sentence that names no moment. */
  at?: string
  as?: keyof ReturnType<typeof useWhen>
  said?: string
}) {
  const written = useWhen()[as]
  return said.replace(HERE, () => written(String(at)))
}
