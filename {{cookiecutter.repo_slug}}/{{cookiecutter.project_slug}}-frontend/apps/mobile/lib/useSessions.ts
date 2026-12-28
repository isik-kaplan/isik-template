import { useEffect, useState } from 'react'

{% if cookiecutter.impersonation != "excluded" -%}
import { getApi } from '@/lib/api'
{% endif -%}
import { getAuthApi } from '@/lib/session'

{% if cookiecutter.impersonation != "excluded" -%}
import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

{% endif -%}
import { useIsMounted } from '@isikk/core/hooks'

type Session = { id: number; ip: string; is_current: boolean; user_agent: string; created_at: number }

/** Where this person is signed in, signing out of some of it, and every time support signed in as them. */
export function useSessions() {
  const [sessions, setSessions] = useState<Session[]>([])
{%- if cookiecutter.impersonation != "excluded" %}
  const [support, setSupport] = useState<ApiType<'SupportSession'>[]>([])
{%- endif %}
  const [pending, setPending] = useState<number[] | null>(null)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .sessions()
      .then(({ data }) => {
        if (isMounted()) setSessions(data?.data ?? [])
      })
{%- if cookiecutter.impersonation != "excluded" %}
    getApi()
      .supportSessions()
      .then(({ data }) => {
        if (isMounted()) setSupport(data ?? [])
      })
{%- endif %}
  }, [isMounted])

  const others = sessions.filter((session) => !session.is_current)

  async function revoke(ids: number[]) {
    setPending(ids)
    const { data } = await getAuthApi().endSessions(ids)
    setPending(null)
    if (data) setSessions(data.data)
  }

  return {
    sessions,
    others,
    pending,
    revoke,
{%- if cookiecutter.impersonation != "excluded" %}
    support,
{%- endif %}
  }
}
