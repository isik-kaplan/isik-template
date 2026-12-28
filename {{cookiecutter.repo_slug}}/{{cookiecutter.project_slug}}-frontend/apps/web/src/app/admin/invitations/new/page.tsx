import { newPage } from '@/components/app-admin/pages/newPage'
import { InviteForm } from '@/components/app-invitations/InviteForm'

import { invitations } from '../resource'

/** Inviting somebody by email, for whoever may; what they arrive holding is capped by what the inviter may grant. */
export default newPage(invitations, async ({ api }) => (
  <InviteForm permissions={(await api.permissions()).data ?? []} />
))
