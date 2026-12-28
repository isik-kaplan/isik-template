'use client'

import { type ReactNode, useId, useState } from 'react'

import { ChevronDown, X } from 'lucide-react'

import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { formatDay } from '@/lib/secondFactor'
import { cn } from '@/lib/utils'

import { FilterBar } from './FilterBar'
import { FilterControl } from './FilterControl'
import { type FilterSpec, queryFrom, wordFor } from './filterSpec'
import { useFilterParams } from './useFilterParams'

/** The query parameters one filter owns. */
function paramsOf<Query>(spec: FilterSpec<Query>): string[] {
  return (spec.kind === 'many' ? [spec.name, spec.match, spec.presence] : [spec.name]).filter(
    (name) => name !== undefined
  )
}

/** What a filter narrows to, in words, or undefined while it narrows nothing. */
function told<Query>(
  spec: FilterSpec<Query>,
  heldAll: (name: string) => string[],
  t: Translate,
  language: string
): string | undefined {
  const asked = Object.fromEntries(
    paramsOf(spec).map((name) => {
      const held = heldAll(name)
      return [name, held.length > 1 ? held : held[0]]
    })
  )
  const query = queryFrom([spec], asked) as Record<string, unknown>
  const value = query[spec.name]
  if (spec.kind === 'many' && value === undefined) {
    const present = spec.presence && query[spec.presence]
    if (typeof present !== 'boolean') return undefined
    return t('auth:filterTold', { label: spec.label, value: present ? spec.words.some : spec.words.none })
  }
  if (value === undefined) return undefined
  if (spec.kind === 'date') {
    return t('auth:filterToldDay', { label: spec.label, day: formatDay(String(value), language, 'medium') })
  }
  const words = [value].flat().map((each) => wordFor(spec, String(each)))
  const named = spec.kind === 'remote' ? spec.valueLabel : undefined
  return t('auth:filterTold', { label: spec.label, value: named ?? words.join(', ') })
}

/** A filter row whose later filters unfold beneath it. While they're folded, each that narrows is a tag that takes it
 *  off, so none narrows the listing unseen. */
export function MoreFilters<Query>({ specs, children }: { specs: FilterSpec<Query>[]; children: ReactNode }) {
  const { t, i18n } = useClientTranslation(['auth'])
  const { heldAll, showAll } = useFilterParams()
  const [open, setOpen] = useState(false)
  const id = useId()

  const on = specs.flatMap((spec) => {
    const words = told(spec, heldAll, t, i18n.language)
    return words ? [{ spec, words }] : []
  })
  const clear = (cleared: FilterSpec<Query>[]) =>
    showAll(Object.fromEntries(cleared.flatMap(paramsOf).map((name) => [name, ''])))

  return (
    <div className="flex flex-col gap-3">
      <FilterBar>
        {children}
        <Button
          variant="outline"
          className="h-9"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          {open ? t('auth:filtersFewer') : t('auth:filtersMore')}
          {on.length > 0 && <Badge>{on.length}</Badge>}
          <ChevronDown aria-hidden className={cn('size-4', open && 'rotate-180')} />
        </Button>
      </FilterBar>
      {open && (
        <div id={id} className="border border-border bg-muted/30 p-4">
          <FilterBar>
            {specs.map((spec) => (
              <FilterControl key={spec.name} spec={spec} />
            ))}
          </FilterBar>
        </div>
      )}
      {!open && on.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {on.map(({ spec, words }) => (
            <Button
              key={spec.name}
              variant="secondary"
              size="sm"
              aria-label={t('auth:filterRemove', { filter: words })}
              onClick={() => clear([spec])}
            >
              {words}
              <X aria-hidden className="size-3" />
            </Button>
          ))}
          <Button variant="link" size="sm" onClick={() => clear(specs)}>
            {t('auth:filtersClear')}
          </Button>
        </div>
      )}
    </div>
  )
}
