import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayChangeSiteSettings, maySeeSiteSettings } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type ListsQuery = NonNullable<ApiQuery<'/v0/email-domain-lists/'>>

/** The lists temporary email addresses are known by, and whether they are refused at all. */
export default async function EmailDomainsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeSiteSettings(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const specs = [
    filtersFor<ListsQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:emailDomainsSearchPlaceholder'),
    }),
  ]
  const asked = await searchParams
  const [{ data }, { data: settings }] = await Promise.all([
    api.emailDomainLists(pagedQueryFrom(specs, asked)),
    api.siteSettings(),
  ])
  const lists = data?.results ?? []
  // Awaited rather than nested as an element: an async element only renders under a server renderer.
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const manages = mayChangeSiteSettings(me)
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  const refusing = settings?.fixed.refuse_temporary_emails ?? settings?.refuse_temporary_emails
  // Only the whole list says there is none: a search or a later page leaves some out.
  const nothingToRefuse =
    refusing === true &&
    Object.keys(asked).length === 0 &&
    data !== undefined &&
    !lists.some((list) => list.effect === 'refuse' && list.domain_count > 0)

  return (
    <AdminPage
      title={t('auth:emailDomainsTitle')}
      description={t('auth:emailDomainsPageHint')}
      actions={manages && <Button render={<Link href="/email-domains/new" />}>{t('auth:emailDomainsNew')}</Button>}
    >
      {refusing === false && (
        <p role="status" className="border border-border bg-card p-4 text-sm">
          {t('auth:emailDomainsOff')}{' '}
          <Link href="/settings" className="font-medium underline underline-offset-4">
            {t('auth:adminSettings')}
          </Link>
        </p>
      )}
      {nothingToRefuse && (
        <p role="status" className="border border-border bg-card p-4 text-sm">
          {t('auth:emailDomainsNothing')}
        </p>
      )}
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:emailDomainsTitle')}>
        <ListTable
          rows={lists.length}
          empty={emptyLine(specs, asked, t('auth:emailDomainsEmpty'), t('auth:emailDomainsNoMatches'))}
        >
          <TableHeader>
            <TableRow>
              <TableHead>{t('auth:adminColumnName')}</TableHead>
              <TableHead>{t('auth:emailDomainsEffect')}</TableHead>
              <TableHead>{t('auth:emailDomainsCount')}</TableHead>
              <TableHead>{t('auth:emailDomainsSource')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lists.map((list) => (
              <TableRow key={list.id}>
                <TableCell>
                  {manages ? (
                    <Link href={`/email-domains/${list.id}`} className="font-medium hover:underline">
                      {list.name}
                    </Link>
                  ) : (
                    <span className="font-medium">{list.name}</span>
                  )}
                </TableCell>
                <TableCell>
                  {list.effect === 'allow' ? t('auth:emailDomainsAllow') : t('auth:emailDomainsRefuse')}
                </TableCell>
                <TableCell>{new Intl.NumberFormat(i18n.language).format(list.domain_count)}</TableCell>
                <TableCell className="whitespace-normal">
                  {list.url ? (
                    <div className="flex flex-col gap-0.5">
                      <span className="break-all">{list.url}</span>
                      <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                        {list.fetched_at
                          ? t('auth:emailDomainsReadAt', { when: when.format(new Date(list.fetched_at)) })
                          : t('auth:emailDomainsNotRead')}
                        {list.problem && <Badge variant="destructive">{list.problem}</Badge>}
                      </span>
                    </div>
                  ) : (
                    t('auth:emailDomainsTyped')
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
