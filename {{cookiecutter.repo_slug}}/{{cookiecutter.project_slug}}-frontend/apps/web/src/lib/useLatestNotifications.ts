import { useEffect, useState } from 'react'

import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

const SHOWN = 5

/** The newest few notifications; undefined until they arrive, null if they don't. */
export function useLatestNotifications(): ApiType<'InboxItem'>[] | null | undefined {
  const [items, setItems] = useState<ApiType<'InboxItem'>[] | null>()

  useEffect(() => {
    createApi(apiOrigin())
      .notifications({ page_size: SHOWN })
      .then(
        ({ data }) => setItems(data?.results ?? null),
        // Offline, say.
        () => setItems(null)
      )
  }, [])

  return items
}
