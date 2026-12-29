'use client'

import { type ReactNode, useId, useState } from 'react'

import { ChevronDown } from 'lucide-react'

import { Label } from '@/components/base/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'

import type { FilterOption, ManyWords } from './filterSpec'
import { useFilterParams } from './useFilterParams'

type Mode = 'any' | 'none' | 'some' | 'these'

function Choice({ children, ...input }: React.ComponentProps<'input'> & { children: ReactNode }) {
  return (
    <label className="flex items-center gap-2">
      <input className="size-4 shrink-0 accent-primary" {...input} />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  )
}

/** A filter on several values at once, any or all of them; with `presence`, also on having none, or whichever. */
export function ManyFilter({
  name,
  match,
  presence,
  label,
  anyLabel,
  words,
  options,
}: {
  /** The query parameter holding the values, repeated once for each. */
  name: string
  /** The one saying `all`: any of them otherwise, and without it always. */
  match?: string
  /** The yes-or-no one saying whether there is a value at all. */
  presence?: string
  label: string
  anyLabel: string
  words: ManyWords
  options: FilterOption[]
}) {
  const { t } = useClientTranslation(['auth'])
  const { held, heldAll, showAll } = useFilterParams()
  const id = useId()
  // "These" chosen with none ticked yet: it narrows nothing, so the address bar can't hold it.
  const [picking, setPicking] = useState(false)

  const asked = heldAll(name)
  const ticked = options.filter((option) => asked.includes(option.value))
  const all = ticked.length > 1 && held(match!) === 'all'
  const present = presence && held(presence)
  let mode: Mode = picking ? 'these' : 'any'
  if (ticked.length > 0) mode = 'these'
  else if (present === 'true') mode = 'some'
  else if (present === 'false') mode = 'none'

  const show = (values: string[], has: string, matching = '') =>
    showAll({ [name]: values, ...(match ? { [match]: matching } : {}), ...(presence ? { [presence]: has } : {}) })

  function choose(chosen: Mode) {
    setPicking(chosen === 'these')
    show([], { any: '', none: 'false', some: 'true', these: '' }[chosen])
  }

  function toggle(value: string) {
    const next = options
      .filter((option) => ticked.includes(option) !== (option.value === value))
      .map((option) => option.value)
    // Kept open on "these" after the last is unticked.
    setPicking(true)
    show(next, '', all && next.length > 1 ? 'all' : '')
  }

  const modes: [Mode, string | undefined][] = [
    ['any', anyLabel],
    ['none', words.none],
    ['some', words.some],
    ['these', words.these],
  ]
  const summary =
    ticked.length > 0 ? ticked.map((option) => option.label).join(', ') : modes.find(([each]) => each === mode)![1]

  return (
    <div className="flex flex-col gap-1.5">
      <Label id={`${id}-label`} htmlFor={`${id}-button`}>
        {label}
      </Label>
      <Popover>
        <PopoverTrigger
          id={`${id}-button`}
          aria-labelledby={`${id}-label ${id}-value`}
          className="flex h-9 w-48 items-center justify-between gap-2 rounded-none border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span id={`${id}-value`} className="truncate">
            {summary}
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0 opacity-60" />
        </PopoverTrigger>
        <PopoverContent align="start" aria-labelledby={`${id}-label`} className="gap-2 text-sm">
          {modes.map(
            ([each, text]) =>
              text && (
                <Choice
                  key={each}
                  type="radio"
                  name={`${id}-mode`}
                  checked={mode === each}
                  onChange={() => choose(each)}
                >
                  {text}
                </Choice>
              )
          )}
          {mode === 'these' && (
            <div role="group" aria-label={words.these} className="flex max-h-60 flex-col gap-2 overflow-y-auto pl-6">
              {options.map((option) => (
                <Choice
                  key={option.value}
                  type="checkbox"
                  checked={ticked.includes(option)}
                  onChange={() => toggle(option.value)}
                >
                  {option.label}
                </Choice>
              ))}
            </div>
          )}
          {match && ticked.length > 1 && (
            <div
              role="group"
              aria-label={t('auth:filterMatch')}
              className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-2"
            >
              {(['', 'all'] as const).map((matching) => (
                <Choice
                  key={matching}
                  type="radio"
                  name={`${id}-match`}
                  checked={all === (matching === 'all')}
                  onChange={() =>
                    show(
                      ticked.map((option) => option.value),
                      '',
                      matching
                    )
                  }
                >
                  {matching ? t('auth:filterMatchAll') : t('auth:filterMatchAny')}
                </Choice>
              ))}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}
