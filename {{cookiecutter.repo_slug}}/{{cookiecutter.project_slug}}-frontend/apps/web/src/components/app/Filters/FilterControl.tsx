'use client'

import { DateFilter } from './DateFilter'
import { ManyFilter } from './ManyFilter'
import { RemoteFilter } from './RemoteFilter'
import { SearchFilter } from './SearchFilter'
import { SelectFilter } from './SelectFilter'
import type { FilterSpec } from './filterSpec'

/** The control for one declared filter. */
export function FilterControl<Query>({ spec }: { spec: FilterSpec<Query> }) {
  switch (spec.kind) {
    case 'search':
      return <SearchFilter {...spec} />
    case 'date':
      return <DateFilter {...spec} />
    case 'many':
      return <ManyFilter {...spec} />
    case 'remote':
      return <RemoteFilter {...spec} />
    case 'one':
    case 'boolean':
      return <SelectFilter {...spec} />
  }
}
