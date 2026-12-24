import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { type Application, refusalMessage } from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'

/** The applications this person registered; undefined until the server said. */
export function useRegisteredApplications() {
  const { t } = useTranslation()
  const [applications, setApplications] = useState<Application[] | undefined>()
  const [error, setError] = useState<string | undefined>()

  useEffect(() => {
    void getApi()
      .oauthApplications()
      .then(({ data, error: refusal }) => {
        if (data) setApplications(data.results ?? [])
        else setError(refusalMessage(refusal, t('registeredApplicationsLoadError')))
      })
  }, [t])

  return { applications, error }
}
