import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'

import { useIsMounted } from '@isikk/core/hooks'

/** What the server says is on for this person, from users/me: staff may switch these in the site settings. */
export type ServerSwitches = {
  selfDeletion: boolean
{%- if cookiecutter.oauth_provider != "excluded" %}
  applicationsOn: boolean
{%- endif %}
}

// Until users/me answers, nothing it gates is offered.
const UNKNOWN: ServerSwitches = { selfDeletion: false{% if cookiecutter.oauth_provider != "excluded" %}, applicationsOn: false{% endif %} }

export function useServerSwitches(): ServerSwitches {
  const [switches, setSwitches] = useState(UNKNOWN)
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .me()
      .then(({ data }) => {
        if (data && isMounted()) {
          setSwitches({ selfDeletion: data.self_deletion{% if cookiecutter.oauth_provider != "excluded" %}, applicationsOn: data.applications_on{% endif %} })
        }
      })
      .catch(() => undefined)
  }, [isMounted])

  return switches
}
