'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { ANY } from './filterSpec'

// The URL is the filter, so a narrowed listing can be shared.
export function useFilterParams() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  /** Each parameter set to what it's given: a list repeats it, and nothing or `ANY` clears it. */
  function showAll(changes: Record<string, string | string[]>) {
    const next = new URLSearchParams(searchParams)
    for (const [name, given] of Object.entries(changes)) {
      next.delete(name)
      for (const value of [given].flat()) {
        if (value && value !== ANY) next.append(name, value)
      }
    }
    // Back to page 1: a later page may be empty under the new filter, reading as "nothing matched".
    next.delete('page')
    router.push(`${pathname}?${next}`)
  }

  return {
    /** What one filter currently holds, or '' - which every control reads as unset. */
    held: (name: string) => searchParams.get(name) ?? '',
    /** Every value of one that takes several. */
    heldAll: (name: string) => searchParams.getAll(name),
    show: (name: string, value: string) => showAll({ [name]: value }),
    showAll,
  }
}
