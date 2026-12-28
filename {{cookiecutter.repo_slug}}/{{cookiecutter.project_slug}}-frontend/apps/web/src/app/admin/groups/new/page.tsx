import { GroupForm } from '@/components/app-admin/GroupForm'
import { newPage } from '@/components/app-admin/pages/newPage'

import { groups } from '../resource'

/** A new group, for whoever may grant what it would give. */
export default newPage(groups, async ({ api }) => <GroupForm permissions={(await api.permissions()).data ?? []} />)
