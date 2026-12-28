import { newPage } from '@/components/app-admin/pages/newPage'
import { JoinLinkForm } from '@/components/app-invitations/JoinLinkForm'

import { joinLinks } from '../resource'

/** A new join link, for whoever may make one. */
export default newPage(joinLinks, () => <JoinLinkForm />)
