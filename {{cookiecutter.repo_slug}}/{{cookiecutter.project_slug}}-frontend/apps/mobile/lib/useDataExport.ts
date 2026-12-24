import { useCallback, useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { saveDataExport } from '@/lib/saveDataExport'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { freshIdempotencyKey } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'

type Standing = ApiType<'OwnDataExports'>
type Export = ApiType<'DataExport'>

// How often the screen looks again while a copy is being prepared.
export const LOOK_AGAIN_MS = 5000

/** Whether it is still on its way: asked for, or being written. */
export function isBeingPrepared({ status }: Export): boolean {
  return status === 'queued' || status === 'building'
}

/** Whether there is anything to show: people may ask here, or staff prepared a copy for this person. */
export function hasAnyToShow(standing: Standing): boolean {
  return standing.enabled || standing.exports.length > 0
}

/** The person's copies of their data, looked at again while one is being prepared; undefined until the server said. */
function useStanding() {
  const [standing, setStanding] = useState<Standing | undefined>()
  const isMounted = useIsMounted()

  const look = useCallback(async () => {
    // A locked keychain: there is nobody to ask as, so what was heard last stays.
    const answer = await getApi()
      .dataExports()
      .catch(() => undefined)
    if (answer?.data && isMounted()) setStanding(answer.data)
  }, [isMounted])

  useEffect(() => {
    void look()
  }, [look])

  const preparing = standing?.exports.some(isBeingPrepared) === true
  useEffect(() => {
    if (!preparing) return
    const looking = setInterval(() => void look(), LOOK_AGAIN_MS)
    return () => clearInterval(looking)
  }, [preparing, look])

  return { standing, preparing, look }
}

/** Whether the profile menu leads to it. Until the server answers, it doesn't. */
export function useDataExportOffered(): boolean {
  const { standing } = useStanding()
  return standing !== undefined && hasAnyToShow(standing)
}

/** Asking for a copy of one's own data, and saving it. The backend first sends them off to prove it is them. */
export function useDataExport() {
  const { standing, preparing, look } = useStanding()
  const [busy, setBusy] = useState(false)
  const [told, setTold] = useState<'notAsked' | 'notSaved' | 'saved' | undefined>()

  async function during(act: () => Promise<typeof told>) {
    setBusy(true)
    setTold(undefined)
    const outcome = await act()
    setBusy(false)
    setTold(outcome)
  }

  return {
    standing,
    preparing,
    /** Asked or downloading, with no answer yet: nothing may be pressed. */
    busy,
    /** What came of the last press, where the list doesn't say it. */
    told,
    ask: () =>
      during(async () => {
        const answer = await getApi()
          .requestDataExport(freshIdempotencyKey()['Idempotency-Key'])
          .catch(() => undefined)
        // Not now, because of one this screen hasn't heard of: looked at again, the list says so.
        if (!answer?.response.ok && answer?.response.status !== 409) return 'notAsked'
        await look()
        return undefined
      }),
    save: (each: Export) =>
      during(async () => {
        try {
          return (await saveDataExport(each.id, each.ready_at as string)) ? 'saved' : undefined
        } catch {
          return 'notSaved'
        }
      }),
  }
}
