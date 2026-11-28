import { useEffect, useState } from 'react'

import { getAuthApi } from '@/lib/session'

/**
 * allauth's own answer, read at runtime, so an installed app follows the backend's ACCOUNTS__SIGNUP_OPEN
 * without a rebuild. Open until it answers, and after a failed answer: allauth still refuses a closed signup.
 */
export function useSignupOpen(): boolean {
  const [open, setOpen] = useState(true)

  useEffect(() => {
    // An unreachable backend comes back as a 503 (lib/session's answered), never as a rejection.
    getAuthApi()
      .config()
      .then(({ data }) => setOpen(data?.data.account.is_open_for_signup ?? true))
  }, [])

  return open
}
