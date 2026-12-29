import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
{%- if cookiecutter.offline != "excluded" %}
import { hadNoAnswer } from '@/lib/offline'
import { useOnDevice } from '@/lib/useOnDevice'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Item = ApiType<'InboxItem'>
{%- if cookiecutter.offline != "excluded" %}

// The screen draws every row it has at once, and a copy may hold years of them.
const PAGE = 100
const newest = (pages: number) => ({ index: ['created_at'], reverse: true, limit: PAGE * pages })
const readNow = () => ({ read_at: new Date().toISOString() })
{%- endif %}

const FIRST = { page: 1, types: [] as string[], again: false }
// The page it reaches to, and whether the server has older ones.
const NOTHING = { items: [] as Item[], page: 0, older: false }

/** This person's notifications, newest first, a page at a time, of the types chosen or of all of them, and marking
 *  them read. */
export function useInbox() {
  const [listed, setListed] = useState(NOTHING)
  const [loaded, setLoaded] = useState(false)
  const [kinds, setKinds] = useState<ApiType<'NoticeKind'>[]>([])
  const [asked, setAsked] = useState(FIRST)
  const { types } = asked
{%- if cookiecutter.offline != "excluded" %}
  const [copyPages, setCopyPages] = useState(1)
  const { leads, lead, data, waiting, change } = useOnDevice(
    'inbox',
    (copy) => copy.query('inbox', newest(copyPages)),
    [copyPages]
  )
{%- endif %}

  useEffect(() => {
    getApi()
      .notificationKinds()
      .then(({ data }) => setKinds(data ?? []))
  }, [])

  useEffect(() => {
    // Of the screen gone, or of what was asked before other types were chosen.
    let stale = false
    const { page, types, again } = asked
    getApi()
      .notifications({ page, kind: types })
      .then(({ data{% if cookiecutter.offline != "excluded" %}, response{% endif %} }) => {
        if (stale) return
{%- if cookiecutter.offline != "excluded" %}
        if (hadNoAnswer(response)) lead(true)
{%- endif %}
        // Only the first page of something else asked for clears what is shown when it can't be read.
        if (data || (page === 1 && !again)) {
          setListed((had) => {
            const kept = page === 1 ? [] : had.items
            // One that arrived since moved the rest down, so a page may begin with what the last one ended with.
            const found = (data?.results ?? []).filter(({ id }) => !kept.some((item) => item.id === id))
            return { items: [...kept, ...found], page, older: !!data && page < data.total_pages }
          })
        }
        setLoaded(true)
      })
    return () => {
      stale = true
    }
  }, [asked{% if cookiecutter.offline != "excluded" %}, lead{% endif %}])

  const marked = (read: Item) =>
    setListed((had) => ({ ...had, items: had.items.map((item) => (item.id === read.id ? read : item)) }))

  async function read(id: string) {
{%- if cookiecutter.offline != "excluded" %}
    if (leads) {
      await change(id, readNow())
      return
    }
    const { data, response } = await getApi().markNotificationRead(id)
    if (data) marked(data)
    else if (hadNoAnswer(response)) await change(id, readNow())
{%- else %}
    const { data } = await getApi().markNotificationRead(id)
    if (data) marked(data)
{%- endif %}
  }

  async function readAll() {
{%- if cookiecutter.offline != "excluded" %}
    if (leads || hadNoAnswer((await getApi().markAllNotificationsRead()).response)) {
      for (const { id } of unread) await change(id, readNow())
      return
    }
{%- else %}
    await getApi().markAllNotificationsRead()
{%- endif %}
    setAsked({ page: 1, types, again: true })
  }

  // Undefined while the first answer{% if cookiecutter.offline != "excluded" %}, or the first read of the copy,{% endif %} is awaited.
  const answered = loaded ? listed.items : undefined
{%- if cookiecutter.offline != "excluded" %}
  // The copy holds every type.
  const copied = types.length > 0 ? data?.filter(({ kind }) => types.includes(kind)) : data
  const shown = leads ? copied : answered
  const older = leads ? data?.length === PAGE * copyPages : listed.older
{%- else %}
  const shown = answered
  const { older } = listed
{%- endif %}
  const unread = (shown ?? []).filter((item) => !item.read_at)

  return {
    shown,
    unread,
{%- if cookiecutter.offline != "excluded" %}
    waiting,
{%- endif %}
    read,
    readAll,
    older,
    showOlder: () => {
{%- if cookiecutter.offline != "excluded" %}
      setCopyPages(copyPages + 1)
{%- endif %}
      setAsked({ ...asked, page: listed.page + 1 })
    },
    /** Those that reach an inbox. */
    offered: kinds
      .filter(({ channels }) => channels.inbox && channels.inbox.policy !== 'never')
      .map(({ kind, label }) => ({ value: kind, label: label ?? kind })),
    types,
    choose: (types: string[]) => setAsked({ ...FIRST, types }),
  }
}
