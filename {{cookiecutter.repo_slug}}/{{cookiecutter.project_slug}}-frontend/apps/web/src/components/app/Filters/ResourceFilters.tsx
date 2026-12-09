'use client'

import type { ReactNode } from 'react'

import { FilterBar } from './FilterBar'
import { RemoteFilter } from './RemoteFilter'
import { SearchFilter } from './SearchFilter'
import { SelectFilter } from './SelectFilter'
import type { FilterSpec } from './filterSpec'

/** A listing's controls from one declaration; `children` for a filter that is not one API parameter. Its sorting is
 *  its headers', so shows nothing here. */
export function ResourceFilters<Query>({ specs, children }: { specs: FilterSpec<Query>[]; children?: ReactNode }) {
  return (
    <FilterBar>
      {specs.map((spec) => {
        if (spec.kind === 'ordering') {
          return null
        }
        if (spec.kind === 'search') {
          return <SearchFilter key={spec.name} name={spec.name} label={spec.label} placeholder={spec.placeholder} />
        }
        if (spec.kind === 'remote') {
          return (
            <RemoteFilter
              key={spec.name}
              name={spec.name}
              label={spec.label}
              anyLabel={spec.anyLabel}
              source={spec.source!}
              valueLabel={spec.valueLabel}
            />
          )
        }
        return (
          <SelectFilter
            key={spec.name}
            name={spec.name}
            label={spec.label}
            anyLabel={spec.anyLabel}
            options={spec.options}
          />
        )
      })}
      {children}
    </FilterBar>
  )
}
