import { useEffect, useState } from 'react'

import type { DeviceCopy, DeviceTables } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { useDeviceCopy } from './offline'
import { useLiveQuery, usePendingWrites, useSyncStatus } from '@isikk/core/sync/react'

/**
 * What a screen shows from the phone's own copy, and changes there. The copy leads once the server couldn't be asked,
 * the person went offline, or something of this table waits to be sent, and goes on leading until the screen is left:
 * what the server said before may be older.
 */
export function useOnDevice<M extends keyof DeviceTables, R>(
  table: M,
  read: (copy: DeviceCopy) => Promise<R>,
  /** What `read` reads by, for it to be read again once that changes. */
  deps: readonly unknown[] = []
) {
  const copy = useDeviceCopy()
  const { data } = useLiveQuery(copy, read, deps, { models: [table] })
  const waiting = usePendingWrites(copy).entries.filter(({ model }) => model === table)
  const offline = useSyncStatus(copy)?.mode === 'offline'
  const [led, setLed] = useState(false)

  const leads = offline || waiting.length > 0
  useEffect(() => {
    if (leads) setLed(true)
  }, [leads])

  return {
    leads: copy !== null && (led || leads),
    data,
    /** The changes of this table not sent yet. */
    waiting,
    lead: setLed,
    /** Makes a change here, to be sent later. False when the copy has no such row yet, or there is no copy. */
    async change(id: string, patch: Partial<DeviceTables[M]>): Promise<boolean> {
      if (!copy) return false
      try {
        await copy.update(table, id, patch)
      } catch {
        return false
      }
      setLed(true)
      return true
    },
  }
}
