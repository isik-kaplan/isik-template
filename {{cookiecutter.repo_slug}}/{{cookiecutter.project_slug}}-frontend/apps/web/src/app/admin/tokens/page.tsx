import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'
import { TokensBulkActions } from '@/components/app-admin/TokensBulkActions'
import { BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TablePanel } from '@/components/app/TablePanel'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayRevokeTokens, maySeeEveryToken } from '@/lib/access'
import { personLabel } from '@/lib/names'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type TokensQuery = NonNullable<ApiQuery<'/v0/staff-personal-access-tokens/'>>

/** Everybody's personal access tokens, for staff; whoever manages accounts revokes them. */
export default async function TokensPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeEveryToken(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  // The picked owner's name, so the filter reads as a person rather than an id.
  const owner = typeof asked.user === 'string' && asked.user ? (await api.user(asked.user)).data : undefined
  const specs = [
    filtersFor<TokensQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:staffTokensSearchPlaceholder'),
    }),
    filtersFor<TokensQuery>().remote({
      name: 'user',
      label: t('auth:staffTokensOwnerFilter'),
      anyLabel: t('auth:adminAnyone'),
      source: 'people',
      valueLabel: owner && personLabel(owner),
    }),
    filtersFor<TokensQuery>().ordering({ name: 'ordering', fields: ['created_at', 'expires_at', 'last_used_at'] }),
  ]
  const { data } = await api.staffPersonalAccessTokens(pagedQueryFrom(specs, asked))
  const tokens = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const revokes = mayRevokeTokens(me)

  return (
    <AdminPage title={t('auth:staffTokensTitle')} description={t('auth:staffTokensHint')}>
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:staffTokensTitle')}>
        <BulkSelection ids={revokes ? tokens.map((token) => token.id) : []}>
          {revokes && <TokensBulkActions />}
          <ListTable
            rows={tokens.length}
            empty={emptyLine(specs, asked, t('auth:staffTokensEmpty'), t('auth:staffTokensNoMatches'))}
          >
            <TableHeader>
              <TableRow>
                {revokes && (
                  <TableHead className="w-8">
                    <SelectAllBox label={t('auth:adminSelectAll')} />
                  </TableHead>
                )}
                <TableHead>{t('auth:staffTokensColumnOwner')}</TableHead>
                <TableHead>{t('auth:staffTokensColumnName')}</TableHead>
                <TableHead>{t('auth:staffTokensColumnScopes')}</TableHead>
                <SortableHeader field="expires_at" label={t('auth:staffTokensColumnExpires')} />
                <SortableHeader field="last_used_at" label={t('auth:staffTokensColumnLastUsed')} />
                {revokes && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tokens.map((token) => (
                <TableRow key={token.id}>
                  {revokes && (
                    <TableCell>
                      <RowBox id={token.id} label={t('auth:adminSelectRow', { name: token.name })} />
                    </TableCell>
                  )}
                  <TableCell>
                    <Link href={`/people/${token.user}`} className="font-medium hover:underline">
                      {token.owner}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/tokens/${token.id}`} className="hover:underline">
                      {token.name}
                    </Link>
                  </TableCell>
                  {/* Counted, not listed: the token's own page names each one. */}
                  <TableCell className="text-muted-foreground">
                    {token.scopes.length
                      ? t('auth:staffTokensScopeCount', { count: token.scopes.length })
                      : t('auth:staffTokensNoScopes')}
                  </TableCell>
                  <TableCell>
                    {token.expires_at ? when.format(new Date(token.expires_at)) : t('auth:staffTokensNever')}
                  </TableCell>
                  <TableCell>
                    {token.last_used_at ? when.format(new Date(token.last_used_at)) : t('auth:staffTokensNever')}
                  </TableCell>
                  {revokes && (
                    <TableCell className="text-right">
                      <RevokeTokenButton id={token.id} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        </BulkSelection>
      </TablePanel>
      {paginator}
    </AdminPage>
  )
}
