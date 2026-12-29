import { usePathname } from 'next/navigation'

import { useEffect, useState } from 'react'

import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { onRead } from '@/lib/notificationsRead'

/** How many notifications are unread: counted on arriving at a page and whenever one is read, rather than polled. */
export function useUnread(): number {
  const pathname = usePathname()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let current = true
    async function count() {
      // One row is enough: the page's `count` is the number.
      const { data } = await createApi(apiOrigin()).notifications({ unread: true, page_size: 1 })
      if (current) setUnread(data?.count ?? 0)
    }
    void count()
    const stop = onRead(() => void count())
    return () => {
      current = false
      stop()
    }
  }, [pathname])

  return unread
}
