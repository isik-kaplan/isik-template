import { useEffect, useRef } from 'react'

import { useOffline } from '@/components/app/OfflineProvider'

import { useClientTranslation } from '@/i18n/client'
import { sendLater } from '@/lib/offline'
import { useAPISubmit } from '@/lib/submit'

import type { VersionedHeaders } from '@{{ cookiecutter.repo_slug }}/api'
import type { StaffEdits } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { useLiveQuery } from '@isikk/core/sync/react'
import { toast } from 'sonner'

type Model = keyof StaffEdits
type Edited = { model: Model; id: string }

export type StaffEdit<M extends Model = Model> = {
  model: M
  id: string
  /** Only what they changed: these are the fields a clash is judged by. */
  changes: Partial<StaffEdits[M]>
  /** The row as the page loaded it. */
  row: StaffEdits[M]
  etag: string | null
  /** What it is called in the list of waiting changes. */
  label: string
}

/** Saves what staff change: at once with internet, and left on the device to be sent later without. `waiting` is
 *  whether a change of any of `edited` still waits, and `onSent` runs once none does. */
export function useStaffEdit(edited: readonly Edited[], onSent: () => void) {
  const { t } = useClientTranslation(['auth'])
  const { copy } = useOffline()
  const { isSubmitting, submit } = useAPISubmit()
  const { data: waiting = false } = useLiveQuery(
    copy,
    async (held) => {
      const waits = await Promise.all(edited.map(({ model, id }) => held.pendingFor(model, id)))
      return waits.some((entries) => entries.length > 0)
    },
    [edited.map(({ id }) => id).join()],
    { models: edited.map(({ model }) => model) }
  )
  const sent = useRef(onSent)
  const waited = useRef(false)
  useEffect(() => {
    sent.current = onSent
  })
  useEffect(() => {
    if (waited.current && !waiting) sent.current()
    waited.current = waiting
  }, [waiting])

  async function leave<M extends Model>({ model, id, changes, row, etag, label }: StaffEdit<M>) {
    if (!etag || !(await sendLater(copy, (held) => held.queueUpdate(model, id, changes, { row, etag, label })))) {
      return false
    }
    toast.info(t('auth:offlineWaits'))
    return true
  }

  async function save<M extends Model>(
    edit: StaffEdit<M>,
    send: (headers: VersionedHeaders) => Promise<{ response: Response }>,
    options: Parameters<typeof submit>[1]
  ): Promise<boolean> {
    // Behind what already waits for this row: sent past it, the two would clash.
    if (copy && (await copy.pendingFor(edit.model, edit.id)).length > 0 && (await leave(edit))) return true
    return submit(send as Parameters<typeof submit>[0], { ...options, etag: edit.etag, unanswered: () => leave(edit) })
  }

  return { isSubmitting, submit, save, waiting }
}
