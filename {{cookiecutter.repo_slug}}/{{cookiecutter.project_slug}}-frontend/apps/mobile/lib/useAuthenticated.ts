import { useEffect, useState } from 'react'

import { meetAge } from './ageGate'
import { setLanguage } from './i18n'
{%- if cookiecutter.invitations != "excluded" %}
import { dropInvitation } from './invitation'
{%- endif %}
import { getAuthApi, holdsSession } from './session'
import { useIsMounted } from '@isikk/core/hooks'

/** null while the check is in flight. */
export function useAuthenticated(): boolean | null {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .session()
      .then(async ({ data, error }) => {
        // Unreachable, with no answer either way: a stored session counts, so the app opens offline.
        const answer = data?.meta.is_authenticated ?? error?.meta?.is_authenticated ?? (await holdsSession())
        if (!isMounted()) return
        setAuthenticated(answer)
        if (data?.data?.user.language) setLanguage(data.data.user.language)
        if (data?.meta.is_authenticated && data.data?.user) await meetAge(data.data.user)
{%- if cookiecutter.invitations != "excluded" %}
        if (data?.meta.is_authenticated) await dropInvitation()
{%- endif %}
      })
  }, [isMounted])

  return authenticated
}
