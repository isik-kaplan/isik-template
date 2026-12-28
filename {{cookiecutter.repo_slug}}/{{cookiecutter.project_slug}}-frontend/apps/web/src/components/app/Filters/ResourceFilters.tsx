'use client'

import type { ReactNode } from 'react'

import { FilterBar } from './FilterBar'
import { FilterControl } from './FilterControl'
import { MoreFilters } from './MoreFilters'
import type { FilterSpec } from './filterSpec'

// A listing with more filters than this shows only the first of them, and the rest behind "More filters".
const MOST = 5
const SHOWN = 3

/** A listing's controls from one declaration, most used first: with many, the later ones are folded away. `children`
 *  for a filter that is not one API parameter. Its sorting is its headers', so shows nothing here. */
export function ResourceFilters<Query>({ specs, children }: { specs: FilterSpec<Query>[]; children?: ReactNode }) {
  const filters = specs.filter((spec) => spec.kind !== 'ordering')
  const shown = filters.length > MOST ? filters.slice(0, SHOWN) : filters
  const folded = filters.slice(shown.length)
  const controls = (
    <>
      {shown.map((spec) => (
        <FilterControl key={spec.name} spec={spec} />
      ))}
      {children}
    </>
  )
  return folded.length > 0 ? <MoreFilters specs={folded}>{controls}</MoreFilters> : <FilterBar>{controls}</FilterBar>
}
