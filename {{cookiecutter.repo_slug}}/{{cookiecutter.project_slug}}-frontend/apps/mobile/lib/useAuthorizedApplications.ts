import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { describedScopes } from '@/lib/scopes'

import { type ApiType, detailOf } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey, useIsMounted } from '@isikk/core/hooks'

type Authorized = ApiType<'AuthorizedApplication'>

/** The applications let into the account, and shutting one out. */
export function useAuthorizedApplications() {
  const { t, i18n } = useTranslation()
  const [applications, setApplications] = useState<Authorized[]>([])
  const [loaded, setLoaded] = useState(false)
  const [described, setDescribed] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<number | null>(null)
  const [error, setError] = useState<string | undefined>()
  // Keyed by which one, so a retry after a lost answer is the same revoke rather than a second.
  const revoking = useIdempotencyKey()
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void Promise.all([api.authorizedApplications(), api.delegatableScopes()]).then(([authorized, scopes]) => {
      if (!isMounted()) return
      setApplications(authorized.data ?? [])
      setLoaded(true)
      setDescribed(describedScopes(scopes.data))
    })
  }, [isMounted])

  async function revoke(id: number) {
    setError(undefined)
    setPending(id)
    const { error: refusal, response } = await getApi().revokeAuthorizedApplication(id, revoking.keyFor(id))
    if (!isMounted()) return
    setPending(null)
    if (!response.ok) {
      setError(detailOf(refusal) ?? t('authorizedApplicationsRevokeError'))
      return
    }
    revoking.used()
    setApplications((current) => current.filter((application) => application.id !== id))
  }

  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

  return { day, revoke, applications, loaded, described, pending, error }
}
