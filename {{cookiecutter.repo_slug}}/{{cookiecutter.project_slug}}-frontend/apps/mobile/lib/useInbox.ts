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
const NEWEST = { index: ['created_at'], reverse: true, limit: 100 }
const readNow = () => ({ read_at: new Date().toISOString() })
{%- endif %}

/** This person's notifications, newest first, of the types chosen or of all of them, and marking them read. */
export function useInbox() {
  const [items, setItems] = useState<Item[]>([])
  const [loaded, setLoaded] = useState(false)
  const [kinds, setKinds] = useState<ApiType<'NoticeKind'>[]>([])
  const [types, setTypes] = useState<string[]>([])
{%- if cookiecutter.offline != "excluded" %}
  const { leads, lead, data, waiting, change } = useOnDevice('inbox', (copy) => copy.query('inbox', NEWEST))
{%- endif %}

  useEffect(() => {
    getApi()
      .notificationKinds()
      .then(({ data }) => setKinds(data ?? []))
  }, [])

  useEffect(() => {
    // Of the screen gone, or of what was asked before other types were chosen.
    let stale = false
    getApi()
      .notifications({ kind: types })
      .then(({ data{% if cookiecutter.offline != "excluded" %}, response{% endif %} }) => {
        if (stale) return
{%- if cookiecutter.offline != "excluded" %}
        if (hadNoAnswer(response)) lead(true)
{%- endif %}
        setItems(data?.results ?? [])
        setLoaded(true)
      })
    return () => {
      stale = true
    }
  }, [types{% if cookiecutter.offline != "excluded" %}, lead{% endif %}])

  async function read(id: string) {
{%- if cookiecutter.offline != "excluded" %}
    if (leads) {
      await change(id, readNow())
      return
    }
    const { data: marked, response } = await getApi().markNotificationRead(id)
    if (marked) setItems((current) => current.map((item) => (item.id === id ? marked : item)))
    else if (hadNoAnswer(response)) await change(id, readNow())
{%- else %}
    const { data } = await getApi().markNotificationRead(id)
    if (data) setItems((current) => current.map((item) => (item.id === id ? data : item)))
{%- endif %}
  }

  async function readAll() {
{%- if cookiecutter.offline != "excluded" %}
    if (leads || hadNoAnswer((await getApi().markAllNotificationsRead()).response)) {
      for (const { id } of unread) await change(id, readNow())
      return
    }
    const { data: relisted } = await getApi().notifications({ kind: types })
    if (relisted) setItems(relisted.results)
{%- else %}
    await getApi().markAllNotificationsRead()
    const { data } = await getApi().notifications({ kind: types })
    if (data) setItems(data.results)
{%- endif %}
  }

  // Undefined while the first answer{% if cookiecutter.offline != "excluded" %}, or the first read of the copy,{% endif %} is awaited.
  const answered = loaded ? items : undefined
{%- if cookiecutter.offline != "excluded" %}
  // The copy holds every type.
  const copied = types.length > 0 ? data?.filter(({ kind }) => types.includes(kind)) : data
  const shown = leads ? copied : answered
{%- else %}
  const shown = answered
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
    /** Those that reach an inbox. */
    offered: kinds
      .filter(({ channels }) => channels.inbox && channels.inbox.policy !== 'never')
      .map(({ kind, label }) => ({ value: kind, label: label ?? kind })),
    types,
    choose: setTypes,
  }
}
