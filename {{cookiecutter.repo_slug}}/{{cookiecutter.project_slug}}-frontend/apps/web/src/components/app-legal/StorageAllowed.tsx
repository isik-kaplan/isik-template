'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { chooseAnalytics, useAnalyticsChoice } from '@/lib/analyticsChoice'
import { browserPushState, removeBrowserPush } from '@/lib/browserPush'
import { chooseToKeep, useMayKeep } from '@/lib/storageChoices'
import type { StorageItem } from '@/lib/storageDisclosure'

const never = () => () => {}

function Box({
  name,
  checked,
  note,
  onChange,
}: {
  name: string
  checked: boolean
  /** Why it can't be changed here, which fixes it. */
  note?: string
  onChange?: (on: boolean) => void
}) {
  const { t } = useClientTranslation(['legal'])
  // Off until the page answers: a box pressed before would look unticked with nothing turned off.
  const answers = useSyncExternalStore(
    never,
    () => true,
    () => false
  )
  return (
    <label className="flex min-h-5 items-center gap-2 whitespace-nowrap">
      <input
        type="checkbox"
        aria-label={t('legal:storageAllow', { name })}
        className="size-4 accent-primary"
        checked={checked}
        disabled={!answers || note !== undefined}
        onChange={(event) => onChange?.(event.target.checked)}
      />
      <span className="text-muted-foreground">{note}</span>
    </label>
  )
}

function Kept({ name }: { name: string }) {
  return <Box name={name} checked={useMayKeep(name)} onChange={(on) => chooseToKeep(name, on)} />
}

/** Google's cookies come and go together, by the answer the banner asks for. */
function Analytics({ name }: { name: string }) {
  const { t } = useClientTranslation(['legal'])
  const choice = useAnalyticsChoice()
  return (
    <Box
      name={name}
      checked={choice === 'accepted'}
      note={choice === 'refused' ? t('legal:storageNotUsed') : undefined}
      onChange={(on) => chooseAnalytics(on ? 'accepted' : 'rejected')}
    />
  )
}

/** Turned on in the notification settings, where the browser asks; turned off there or here. */
function Push({ name }: { name: string }) {
  const { t } = useClientTranslation(['legal'])
  const [on, setOn] = useState(false)
  const look = () => browserPushState().then((state) => setOn(state === 'on'))
  useEffect(() => void look(), [])
  return (
    <Box
      name={name}
      checked={on}
      note={on ? undefined : t('legal:storageNotUsed')}
      onChange={() => void removeBrowserPush().then(look)}
    />
  )
}

/** Whether the site may store an item, and the way to change it; one it can't work without is fixed. */
export function StorageAllowed({ item: { name, choice } }: { item: StorageItem }) {
  const { t } = useClientTranslation(['legal'])
  if (choice === 'keep') return <Kept name={name} />
  if (choice === 'analytics') return <Analytics name={name} />
  if (choice === 'push') return <Push name={name} />
  return <Box name={name} checked note={t('legal:storageNeeded')} />
}
