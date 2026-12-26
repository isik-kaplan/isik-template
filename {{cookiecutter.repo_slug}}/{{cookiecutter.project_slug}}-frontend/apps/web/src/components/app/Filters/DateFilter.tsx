'use client'

import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useFilterParams } from './useFilterParams'

/** One end of a range of days, as the browser's own date picker. */
export function DateFilter({ name, label }: { name: string; label: string }) {
  const { held, show } = useFilterParams()

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`filter-${name}`}>{label}</Label>
      <Input
        id={`filter-${name}`}
        type="date"
        className="w-40"
        value={held(name)}
        onChange={(event) => show(name, event.target.value)}
      />
    </div>
  )
}
