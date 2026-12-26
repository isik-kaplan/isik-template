'use client'

import { useCallback } from 'react'

import { RemoteCombobox, type RemotePage, pageOf } from '@/components/app/RemoteCombobox'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { personLabel } from '@/lib/names'

import type { RemoteSource } from './filterSpec'
import { LISTING_PAGE_SIZE } from './paging'
import { useFilterParams } from './useFilterParams'

/** How each source is searched, one page at a time. */
export const REMOTE_SOURCES: Record<RemoteSource, (term: string, page: number) => Promise<RemotePage>> = {
  people: searchPeople,
  groups: searchGroups,
  labels: searchLabels,
}

async function searchLabels(term: string, page: number) {
  const { data } = await createApi(apiOrigin()).labels({
    search: term || undefined,
    page,
    page_size: LISTING_PAGE_SIZE,
  })
  return pageOf(data, page, (label) => ({ value: label.id, label: label.name }))
}

async function searchGroups(term: string, page: number) {
  const { data } = await createApi(apiOrigin()).groups({
    search: term || undefined,
    page,
    page_size: LISTING_PAGE_SIZE,
  })
  return pageOf(data, page, (group) => ({ value: group.id, label: group.name }))
}

async function searchPeople(term: string, page: number) {
  const { data } = await createApi(apiOrigin()).users({ search: term || undefined, page, page_size: LISTING_PAGE_SIZE })
  return pageOf(data, page, (person) => ({ value: person.id, label: personLabel(person) }))
}

/** A filter on one row, picked by searching the server for it. */
export function RemoteFilter({
  name,
  label,
  anyLabel,
  source,
  valueLabel,
}: {
  name: string
  label: string
  anyLabel: string
  source: RemoteSource
  valueLabel?: string
}) {
  const { t } = useClientTranslation(['auth'])
  const { held, show } = useFilterParams()
  const search = useCallback((term: string, page: number) => REMOTE_SOURCES[source](term, page), [source])

  return (
    <RemoteCombobox
      className="w-64"
      label={label}
      value={held(name)}
      valueLabel={valueLabel}
      anyLabel={anyLabel}
      placeholder={t('auth:adminPickPlaceholder')}
      searchingLabel={t('auth:adminPickSearching')}
      emptyLabel={t('auth:adminPickEmpty')}
      moreLabel={t('auth:adminPickMore')}
      search={search}
      onPick={(value) => show(name, value)}
    />
  )
}
