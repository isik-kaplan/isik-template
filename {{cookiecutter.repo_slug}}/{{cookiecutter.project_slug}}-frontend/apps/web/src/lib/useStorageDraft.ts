'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
{%- if cookiecutter.offline != "excluded" %}

import { useOffline } from '@/components/app/OfflineProvider'
{%- endif %}

import { chooseAnalytics, useAnalyticsChoice } from '@/lib/analyticsChoice'
import { browserPushState, removeBrowserPush } from '@/lib/browserPush'
{%- if cookiecutter.offline != "excluded" %}
import { OFFLINE_COPY } from '@/lib/offlineKept'
{%- endif %}
import { chooseToKeep, useRefusedNames } from '@/lib/storageChoices'
import type { StorageItem } from '@/lib/storageDisclosure'

const never = () => () => {}

export type StorageGroup = 'needed' | 'preferences' | 'counting'
/** Why a tick can't be changed: the site needs it, or it isn't in use, which only its own place turns on. */
export type Fixed = 'needed' | 'notUsed'
export type StorageTick = { item: StorageItem; on: boolean; fixed?: Fixed }

export const groupOf = ({ choice }: Pick<StorageItem, 'choice'>): StorageGroup => {
  if (!choice) return 'needed'
  return choice === 'analytics' ? 'counting' : 'preferences'
}

/** What is ticked together with an item: Google's cookies as one, and what working offline stores as another. */
const switchOf = ({ name, choice }: StorageItem) => (choice === 'keep' ? name : String(choice))

/** What a visitor lets the site keep, as ticks that change nothing until they are saved. */
export function useStorageDraft(items: StorageItem[]) {
  const refused = useRefusedNames()
  const counting = useAnalyticsChoice()
{%- if cookiecutter.offline != "excluded" %}
  const { letGo } = useOffline()
{%- endif %}
  const [push, setPush] = useState(false)
  const [draft, setDraft] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState(false)
  // Until the page answers, a tick pressed would look changed with nothing behind it.
  const answers = useSyncExternalStore(
    never,
    () => true,
    () => false
  )

  const lookAtPush = useCallback(() => browserPushState().then((state) => setPush(state === 'on')), [])
  useEffect(() => void lookAtPush(), [lookAtPush])

  const stored: Record<string, boolean> = {
    analytics: counting === 'accepted',
    push,
{%- if cookiecutter.offline != "excluded" %}
    offline: !refused.includes(OFFLINE_COPY),
{%- endif %}
  }
  const now = (id: string) => stored[id] ?? !refused.includes(id)
  const fixed = (item: StorageItem): Fixed | undefined => {
    if (!item.choice) return 'needed'
    const unused = (item.choice === 'push' && !push) || (item.choice === 'analytics' && counting === 'refused')
    return unused ? 'notUsed' : undefined
  }

  const ticks: StorageTick[] = items.map((item) => ({
    item,
    on: !item.choice || (draft[switchOf(item)] ?? now(switchOf(item))),
    fixed: fixed(item),
  }))
  const free = items.filter((item) => !fixed(item))
  const changed = [...new Set(free.map(switchOf))].filter((id) => id in draft && draft[id] !== now(id))

  const drafted = (to: StorageItem[], on: (item: StorageItem) => boolean) => ({
    ...draft,
    ...Object.fromEntries(to.filter((item) => !fixed(item)).map((item) => [switchOf(item), on(item)])),
  })

  async function apply(wanted: Record<string, boolean>) {
    setSaving(true)
    for (const id of new Set(free.map(switchOf))) {
      const on = wanted[id] ?? now(id)
      // Said even where nothing changed: saving is the answer to a question still open.
      if (id === 'analytics') chooseAnalytics(on ? 'accepted' : 'rejected')
      else if (on !== now(id)) await change(id, on)
    }
    setDraft({})
    setSaving(false)
  }

  async function change(id: string, on: boolean) {
    if (id === 'push') return removeBrowserPush().then(lookAtPush)
{%- if cookiecutter.offline != "excluded" %}
    if (id === 'offline') {
      // Asks first about changes that would be lost, and leaves it on for whoever would rather keep them.
      if (on || (await letGo())) chooseToKeep(OFFLINE_COPY, on)
      return
    }
{%- endif %}
    chooseToKeep(id, on)
  }

  return {
    ticks,
    answers: answers && !saving,
    changed: changed.length > 0,
    /** Ticks or unticks these, but for what is fixed. */
    tick: (to: StorageItem[], on: boolean) => setDraft(drafted(to, () => on)),
    /** Back to what a first visit has: everything but being counted, which nobody agrees to by default. */
    reset: () => setDraft(drafted(items, (item) => item.choice !== 'analytics')),
    save: () => apply(draft),
    /** Ticks or unticks everything there is to choose, and saves that. */
    saveAll: (on: boolean) => apply(drafted(items, () => on)),
  }
}
