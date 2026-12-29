import { useEffect, useState } from 'react'

import type { Activity, ActivityPart } from '@/lib/activity'
import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

const FIRST = { page: 1, parts: [] as ActivityPart[] }

/** What happened to this account, newest first, a page at a time, of the parts chosen or of all of them. */
export function useHistory() {
  const { i18n } = useTranslation()
  const [asked, setAsked] = useState(FIRST)
  const [events, setEvents] = useState<Activity[]>([])
  const [more, setMore] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    // Of the screen gone, or of what was asked before other parts were chosen.
    let stale = false
    const { page, parts } = asked
    const api = getApi()
    void (async () => {
      const { data: me } = await api.me()
      // Past the last page DRF answers 404, which reads as nothing more rather than a crash.
      const { data } = me ? await api.userHistory(me.id, { page, part: parts }) : { data: undefined }
      if (stale) return
      const results = data?.results ?? []
      setEvents((shown) => (page === 1 ? results : [...shown, ...results]))
      setMore(Boolean(data && page < data.total_pages))
      setLoaded(true)
    })()
    return () => {
      stale = true
    }
  }, [asked])

  return {
    when: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }),
    events,
    more,
    showMore: () => setAsked({ ...asked, page: asked.page + 1 }),
    loaded,
    parts: asked.parts,
    choose: (parts: ActivityPart[]) => setAsked({ page: 1, parts }),
  }
}
