import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

import { Text } from './Text'
import { useIsMounted } from '@isikk/core/hooks'

/** The address an accepted invitation must sign up with, when it was sent to one alone. */
export function InvitedAsNotice() {
  const { t } = useTranslation()
  const [email, setEmail] = useState<string | null>(null)
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .carriedInvitation()
      .then(({ data }) => {
        if (isMounted()) setEmail(data?.email ?? null)
      })
  }, [isMounted])

  return email ? <Text testID="invited-as-notice">{t('invitationSignUpAs', { email })}</Text> : null
}
