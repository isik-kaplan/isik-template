import { sUseTranslation } from '@/i18n'
import { invitationsAreOn } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** On signup, the address an invitation was sent to, when it must be the one signed up with. */
export async function InvitedAsNotice() {
  if (!invitationsAreOn()) return null
  const { data } = await (await serverApi()).carriedInvitation()
  if (!data?.email) return null
  const { t } = await sUseTranslation(['auth'])
  return <p className="text-muted-foreground text-sm">{t('auth:invitationSignUpAs', { email: data.email })}</p>
}
