import { useEffect, useState } from 'react'

import type { Activity, ActivityPart } from '@/lib/activity'
import { deviceTimeZone } from '@/lib/age'
import { getApi } from '@/lib/api'
import { ANY_DAY, type Days, daysAsked } from '@/lib/days'

const FIRST = { page: 1, parts: [] as ActivityPart[], days: ANY_DAY }

/** What happened to this account, newest first, a page at a time, of the parts and days chosen or of all of them. */
export function useHistory() {
  const [asked, setAsked] = useState(FIRST)
  const [events, setEvents] = useState<Activity[]>([])
  const [more, setMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [found, setFound] = useState<number>()
  const [counts, setCounts] = useState<Record<string, number>>()
  const { parts, days } = asked

  useEffect(() => {
    // Of the screen gone, or of what was asked before something else was chosen.
    let stale = false
    const { page, parts, days } = asked
    const api = getApi()
    void (async () => {
      const { data: me } = await api.me()
      // Past the last page DRF answers 404, which reads as nothing more rather than a crash.
      const { data } = me
        ? await api.userHistory(me.id, { page, part: parts, ...daysAsked(days) })
        : { data: undefined }
      if (stale) return
      const results = data?.results ?? []
      setEvents((shown) => (page === 1 ? results : [...shown, ...results]))
      setMore(Boolean(data && page < data.total_pages))
      setFound(data?.count)
      setLoaded(true)
    })()
    return () => {
      stale = true
    }
  }, [asked])

  useEffect(() => {
    let stale = false
    const api = getApi()
    void (async () => {
      const { data: me } = await api.me()
      const { data } = me ? await api.userHistoryCounts(me.id, daysAsked(days)) : { data: undefined }
      if (!stale) setCounts(data?.counts)
    })()
    return () => {
      stale = true
    }
  }, [days])

  return {
    events,
    more,
    showMore: () => setAsked({ ...asked, page: asked.page + 1 }),
    loaded,
    found,
    /** How many there are of each part on the days chosen, once known. */
    counts,
    narrowed: parts.length > 0 || (days.from || days.until) !== '',
    parts,
    days,
    choose: (chosen: { days?: Days; parts?: ActivityPart[] }) => setAsked({ parts, days, ...chosen, page: 1 }),
    showAll: () => setAsked(FIRST),
    async daysWithSome(month: string) {
      const { data: me } = await getApi().me()
      const { data } = me ? await getApi().userHistoryDays(me.id, month, deviceTimeZone()) : { data: undefined }
      return data?.days ?? []
    },
  }
}
