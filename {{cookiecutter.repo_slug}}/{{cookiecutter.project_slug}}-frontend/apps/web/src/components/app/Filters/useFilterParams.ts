'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { ANY, searchWith } from '@isikk/core/listing'

// The URL is the filter, so a narrowed listing can be shared.
export function useFilterParams() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  /** Each parameter set to what it's given: a list repeats it, and nothing clears it. */
  function showAll(changes: Record<string, string | string[]>) {
    router.push(`${pathname}?${searchWith(searchParams, changes)}`)
  }

  return {
    /** What one filter currently holds, or '' - which every control reads as unset. */
    held: (name: string) => searchParams.get(name) ?? '',
    /** Every value of one that takes several. */
    heldAll: (name: string) => searchParams.getAll(name),
    show: (name: string, value: string) => showAll({ [name]: value === ANY ? '' : value }),
    showAll,
  }
}
