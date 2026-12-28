import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { historyActionLabels, historyFieldLabels } from '@/lib/history'
import { useTranslation } from '@/lib/i18n'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'

type Event = ApiType<'UserHistory'>

/** What was done to this account, newest first, a page at a time. */
export function useHistory() {
  const { t, i18n } = useTranslation()
  const [events, setEvents] = useState<Event[]>([])
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    const api = getApi()
    void (async () => {
      const { data: me } = await api.me()
      // Past the last page DRF answers 404, which reads as nothing more rather than a crash.
      const { data } = me ? await api.userHistory(me.id, { page }) : { data: undefined }
      if (!isMounted()) return
      setEvents((shown) => [...shown, ...(data?.results ?? [])])
      setMore(Boolean(data && page < data.total_pages))
      setLoaded(true)
    })()
  }, [page, isMounted])

  const actions = historyActionLabels(t)
  const fields = historyFieldLabels(t)
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })

  return { actions, fields, when, events, page, setPage, more, loaded }
}
