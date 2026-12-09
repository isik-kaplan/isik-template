import { cookies } from 'next/headers'

import { personLabel } from '@/lib/names'
import { serverApi } from '@/lib/serverApi'

// Set by the API beside the session cookie while support is signed in as somebody; a hint only, the session decides.
export const IMPERSONATION_HINT_COOKIE = 'impersonating'

export type Impersonation = { name: string; by: string }

/** Whom support is signed in as on this request, and who they are, or null. Asks the API only while the hint
 *  cookie says so, so every other page costs nothing. */
export async function impersonation(): Promise<Impersonation | null> {
  if (!(await cookies()).get(IMPERSONATION_HINT_COOKIE)) return null
  const { data: me } = await (await serverApi()).me()
  return me?.impersonated_by ? { name: personLabel(me), by: me.impersonated_by.label } : null
}
