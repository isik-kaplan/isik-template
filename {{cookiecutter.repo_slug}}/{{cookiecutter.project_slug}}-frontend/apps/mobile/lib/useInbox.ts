import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
{%- if cookiecutter.offline != "excluded" %}
import { hadNoAnswer } from '@/lib/offline'
import { useOnDevice } from '@/lib/useOnDevice'
{%- endif %}

import type { components } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'

type Item = components['schemas']['InboxItem']
{%- if cookiecutter.offline != "excluded" %}

// The screen draws every row it has at once, and a copy may hold years of them.
const NEWEST = { index: ['created_at'], reverse: true, limit: 100 }
const readNow = () => ({ read_at: new Date().toISOString() })
{%- endif %}

/** This person's notifications, newest first, and marking them read. */
export function useInbox() {
  const [items, setItems] = useState<Item[]>([])
  const [loaded, setLoaded] = useState(false)
  const isMounted = useIsMounted()
{%- if cookiecutter.offline != "excluded" %}
  const { leads, lead, data, waiting, change } = useOnDevice('inbox', (copy) => copy.query('inbox', NEWEST))
{%- endif %}

  useEffect(() => {
    getApi()
      .notifications()
      .then(({ data{% if cookiecutter.offline != "excluded" %}, response{% endif %} }) => {
        if (!isMounted()) return
{%- if cookiecutter.offline != "excluded" %}
        if (hadNoAnswer(response)) lead(true)
{%- endif %}
        setItems(data?.results ?? [])
        setLoaded(true)
      })
  }, [isMounted{% if cookiecutter.offline != "excluded" %}, lead{% endif %}])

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
    const { data: relisted } = await getApi().notifications()
    if (relisted) setItems(relisted.results)
{%- else %}
    await getApi().markAllNotificationsRead()
    const { data } = await getApi().notifications()
    if (data) setItems(data.results)
{%- endif %}
  }

  // Undefined while the first answer{% if cookiecutter.offline != "excluded" %}, or the first read of the copy,{% endif %} is awaited.
  const answered = loaded ? items : undefined
{%- if cookiecutter.offline != "excluded" %}
  const shown = leads ? data : answered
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
  }
}
