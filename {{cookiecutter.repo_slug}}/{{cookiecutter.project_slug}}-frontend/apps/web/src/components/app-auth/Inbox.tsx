import { NotificationsList } from '@/components/app-auth/NotificationsList'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor, narrowed, pagedQueryFrom } from '@/components/app/Filters/filterSpec'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'

import { sUseTranslation } from '@/i18n'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type InboxQuery = NonNullable<ApiQuery<'/v0/notifications/inbox/'>>

/** This person's notifications, newest first, narrowed and paged by the address bar. */
export async function Inbox({ asked }: { asked: Asked }) {
  const { t } = await sUseTranslation(['auth'])
  const api = await serverApi()
  const { data: kinds } = await api.notificationKinds()
  const by = filtersFor<InboxQuery>()
  const specs = [
    // The API narrows to the unread only, so there is no asking for the read ones.
    by.one({
      name: 'unread',
      label: t('auth:profileNotificationsFilter'),
      anyLabel: t('auth:profileNotificationsFilterAll'),
      options: [{ value: 'true', label: t('auth:profileNotificationsFilterUnread') }],
    }),
    by.many({
      name: 'kind',
      label: t('auth:filterType'),
      anyLabel: t('auth:filterTypeAny'),
      words: { these: t('auth:filterTypeThese') },
      options: (kinds ?? [])
        .filter((kind) => kind.channels.inbox && kind.channels.inbox.policy !== 'never')
        .map((kind) => ({ value: kind.kind, label: kind.label ?? kind.kind })),
    }),
  ]
  const query = pagedQueryFrom(specs, asked)
  // One row is enough to count the unread: the page's `count` is the number.
  const [page, unread] = await Promise.all([
    api.notifications(query),
    api.notifications({ unread: true, page_size: 1 }),
  ])
  const items = page.data?.results ?? []
  const filtered = narrowed(specs, asked)

  return (
    <NotificationsList
      // The list keeps what was marked read, so another page or filter is another list.
      key={JSON.stringify(query)}
      initialItems={items}
      initialUnread={unread.data?.count ?? 0}
      filtered={filtered}
      filters={(filtered || items.length > 0) && <ResourceFilters specs={specs} />}
      // Awaited rather than nested as an element: an async element only renders under a server renderer.
      paginator={await ResourcePaginator({ specs, asked, totalPages: page.data?.total_pages ?? 0 })}
    />
  )
}
