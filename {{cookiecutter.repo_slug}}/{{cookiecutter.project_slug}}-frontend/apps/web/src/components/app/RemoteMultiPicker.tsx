'use client'

import { useCallback, useRef } from 'react'

import { X } from 'lucide-react'

import { RemoteCombobox, type RemoteOption, type RemotePage } from '@/components/app/RemoteCombobox'
import { Badge } from '@/components/base/badge'

/** A many-to-many field: what is chosen as chips, more added by searching the server for them. */
export function RemoteMultiPicker({
  label,
  chosen,
  onChange,
  search,
  addLabel,
  removeLabel,
  labels,
}: {
  label: string
  chosen: RemoteOption[]
  onChange: (chosen: RemoteOption[]) => void
  search: (term: string, page: number) => Promise<RemotePage>
  // What the box says while nothing is being picked.
  addLabel: string
  removeLabel: (name: string) => string
  labels: { placeholder: string; searching: string; empty: string; more: string }
}) {
  // Remembered as offered, so a pick keeps its name. Stable, or the box would search again each render.
  const offered = useRef(new Map<string, RemoteOption>())
  const searchAndRemember = useCallback(
    async (term: string, page: number) => {
      const found = await search(term, page)
      for (const option of found.options) offered.current.set(option.value, option)
      return found
    },
    [search]
  )

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-wrap gap-1.5" aria-label={label}>
        {chosen.map((option) => (
          <li key={option.value}>
            <Badge variant="secondary" className="gap-1 pr-1">
              {option.label}
              <button
                type="button"
                aria-label={removeLabel(option.label)}
                className="rounded-sm hover:bg-muted"
                onClick={() => onChange(chosen.filter((each) => each.value !== option.value))}
              >
                <X className="size-3" aria-hidden />
              </button>
            </Badge>
          </li>
        ))}
      </ul>
      <RemoteCombobox
        className="max-w-sm"
        label={label}
        value=""
        anyLabel={addLabel}
        placeholder={labels.placeholder}
        searchingLabel={labels.searching}
        emptyLabel={labels.empty}
        moreLabel={labels.more}
        search={searchAndRemember}
        onPick={(value) => {
          const picked = offered.current.get(value)
          if (picked && !chosen.some((each) => each.value === value)) onChange([...chosen, picked])
        }}
      />
    </div>
  )
}
