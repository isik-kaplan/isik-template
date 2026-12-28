import { LabelForm } from '@/components/app-admin/LabelForm'
import { newPage } from '@/components/app-admin/pages/newPage'

import { labels } from '../resource'

/** A new label, for whoever manages accounts. */
export default newPage(labels, () => <LabelForm />)
