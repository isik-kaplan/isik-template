import { useEffect, useState } from 'react'

import { authConfig } from '@/lib/authConfig'

/**
 * The shortest password a person may set, by the server's own validator. Null until it answers, after a failed
 * answer, and where there is no such rule: a form then sends what is typed and lets the server judge.
 */
export function usePasswordMinLength(): number | null {
  const [minLength, setMinLength] = useState<number | null>(null)

  useEffect(() => {
    // An unreachable backend comes back as a 503 (lib/session's answered), never as a rejection.
    authConfig().then(({ data }) => setMinLength(data?.data.account.password_min_length ?? null))
  }, [])

  return minLength
}
