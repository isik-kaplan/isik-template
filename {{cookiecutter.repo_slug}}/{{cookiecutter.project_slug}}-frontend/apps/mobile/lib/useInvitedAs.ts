import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'

import { useIsMounted } from '@isikk/core/hooks'

export type Invited = { email: string; invited_by: string | null }

/** The one address the invitation this phone carries lets sign up, and who sent it. */
export function useInvitedAs(): Invited | undefined {
  const [invited, setInvited] = useState<Invited | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .carriedInvitation()
      .then(({ data }) => {
        if (isMounted() && data?.email) setInvited({ email: data.email, invited_by: data.invited_by })
      })
  }, [isMounted])

  return invited
}
