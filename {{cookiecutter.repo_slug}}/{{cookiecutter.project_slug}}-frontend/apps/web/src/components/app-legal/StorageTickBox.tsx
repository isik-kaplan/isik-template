'use client'

import type { StorageTick } from '@/lib/useStorageDraft'

/** One tick for what may be kept: a dash in it while only some of a group are, and grey where all of it is fixed. */
export function StorageTickBox({
  label,
  ticks,
  answers,
  onTick,
}: {
  label: string
  ticks: Pick<StorageTick, 'on' | 'fixed'>[]
  answers: boolean
  onTick: (on: boolean) => void
}) {
  const free = ticks.filter(({ fixed }) => !fixed)
  const counted = free.length > 0 ? free : ticks
  const all = counted.every(({ on }) => on)
  return (
    <input
      type="checkbox"
      aria-label={label}
      ref={(box) => {
        if (box) box.indeterminate = !all && counted.some(({ on }) => on)
      }}
      checked={all}
      disabled={!answers || free.length === 0}
      onChange={() => onTick(!all)}
    />
  )
}
