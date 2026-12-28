import { notFound } from 'next/navigation'

import { sUseTranslation } from '@/i18n'
import { serverApi } from '@/lib/serverApi'

import type { Me } from './resource'

/** Who is asking for a page, and what every page needs to answer; not found for whoever may not see it. */
export async function visit(may: (me: Me) => boolean | undefined) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !may(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  return { api, me, t, language: i18n.language }
}

export type Visit = Awaited<ReturnType<typeof visit>>
