'use client'

import { DateFilter } from './DateFilter'
import { ManyFilter } from './ManyFilter'
import { RemoteFilter } from './RemoteFilter'
import { SearchFilter } from './SearchFilter'
import { SelectFilter } from './SelectFilter'
import type { FilterSpec } from './filterSpec'

/** The control for one declared filter. */
export function FilterControl<Query>({ spec }: { spec: FilterSpec<Query> }) {
  if (spec.kind === 'search') {
    return <SearchFilter name={spec.name} label={spec.label} placeholder={spec.placeholder} />
  }
  if (spec.kind === 'date') {
    return <DateFilter name={spec.name} label={spec.label} />
  }
  if (spec.kind === 'many') {
    return (
      <ManyFilter
        name={spec.name}
        match={spec.match!}
        presence={spec.presence}
        label={spec.label}
        anyLabel={spec.anyLabel}
        words={spec.words!}
        options={spec.options}
      />
    )
  }
  if (spec.kind === 'remote') {
    return (
      <RemoteFilter
        name={spec.name}
        label={spec.label}
        anyLabel={spec.anyLabel}
        source={spec.source!}
        valueLabel={spec.valueLabel}
      />
    )
  }
  return <SelectFilter name={spec.name} label={spec.label} anyLabel={spec.anyLabel} options={spec.options} />
}
