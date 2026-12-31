import { useTranslation } from '@/lib/i18n'
import type { Invited } from '@/lib/useInvitedAs'

import { Text } from './Text'

/** On signup, whose invitation is being accepted, and the address it was sent to. */
export function InvitedAsNotice({ invited: { email, invited_by } }: { invited: Invited }) {
  const { t } = useTranslation()
  return (
    <Text testID="invited-as-notice">
      {invited_by ? t('invitationSignUpFrom', { email, name: invited_by }) : t('invitationSignUpAs', { email })}
    </Text>
  )
}
