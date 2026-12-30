'use client'

import { startTransition, useOptimistic } from 'react'

import { DayPicker } from '@/components/app/DayPicker'

import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import type { Api } from '@{{ cookiecutter.repo_slug }}/api'

import { useFilterParams } from './useFilterParams'

/** Narrows a listing to a day or some days, held in the address bar as `happened_from` and `happened_until`. */
export function DayRangeFilter({
  daysWithSome,
}: {
  daysWithSome: (api: Api, month: string) => Promise<{ data?: { days: string[] } }>
}) {
  const { held, showAll } = useFilterParams()
  // Shown at once: the second date may be picked before the page for the first has come.
  const [days, setDays] = useOptimistic({
    happened_from: held('happened_from'),
    happened_until: held('happened_until'),
  })

  return (
    <DayPicker
      from={days.happened_from}
      until={days.happened_until}
      onPick={(happened_from, happened_until) =>
        startTransition(() => {
          setDays({ happened_from, happened_until })
          showAll({ happened_from, happened_until })
        })
      }
      daysWithSome={async (month) => (await daysWithSome(createApi(apiOrigin()), month)).data?.days ?? []}
    />
  )
}
