import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIsMounted } from '@isikk/core/hooks'

type Kind = ApiType<'NoticeKind'>
type ChannelState = Kind['channels'][string]

// The order a person reads them in. A channel the project added sorts after, by its name.
const CHANNEL_ORDER = ['inbox', 'email', 'push']

/** A kind's channels this person decides on, or staff decided for them: the webhook is neither. */
export function offeredChannels(kind: Kind): [string, ChannelState][] {
  const rank = (channel: string) => CHANNEL_ORDER.indexOf(channel) + 1 || CHANNEL_ORDER.length + 1
  return Object.entries(kind.channels)
    .filter(([, state]) => state.may_change || state.forced)
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
}

/** Which notifications come on which channel, and choosing. */
export function useNotificationSettings() {
  const { t } = useTranslation()
  const [kinds, setKinds] = useState<Kind[] | undefined>()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    getApi()
      .notificationKinds()
      .then(({ data }) => {
        if (isMounted()) setKinds(data ?? [])
      })
  }, [isMounted])

  async function choose(kind: Kind, channel: string, on: boolean) {
    setError(undefined)
    setPending(`${kind.kind}:${channel}`)
    const { data } = await getApi().chooseNotifications(kind.kind, on, channel)
    if (!isMounted()) return
    setPending(null)
    if (!data) {
      setError(t('notificationSettingsSaveError'))
      return
    }
    // What they get there now is what they chose: a channel they may change isn't forced.
    setKinds((current) =>
      current?.map((each) =>
        each.kind === kind.kind
          ? { ...each, channels: { ...each.channels, [channel]: { ...each.channels[channel], enabled: on } } }
          : each
      )
    )
  }

  const offered = kinds?.filter((kind) => offeredChannels(kind).length > 0)

  return { offered, choose, pending, error }
}
