import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { carryInvitation } from '@/lib/invitation'
import { useAuthenticated } from '@/lib/useAuthenticated'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'
import { router, useLocalSearchParams } from 'expo-router'

type Invitation = ApiType<'InvitationSeenByHolder'>

/** Reading an invitation, and answering it. */
export function useInvitation() {
  const { t } = useTranslation()
  const { token } = useLocalSearchParams<{ token: string }>()
  const authenticated = useAuthenticated()
  const [invitation, setInvitation] = useState<Invitation | null | undefined>()
  const [declined, setDeclined] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .invitationByToken(token)
      .then(({ data }) => {
        if (isMounted()) setInvitation(data ?? null)
      })
  }, [token, isMounted])

  async function accept() {
    await carryInvitation(token)
    router.push('/signup')
  }

  async function decline() {
    setSubmitting(true)
    const { response } = await getApi().declineInvitation(token)
    if (!isMounted()) return
    setSubmitting(false)
    if (response.ok) setDeclined(true)
    else setError(t('invitationGone'))
  }

  return { authenticated, accept, decline, invitation, declined, error, submitting }
}
