import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { JoinLinkActions } from '@/components/app-invitations/JoinLinkActions'
import { JoinLinkUrl } from '@/components/app-invitations/JoinLinkUrl'
import { JoinLinksBulkActions } from '@/components/app-invitations/JoinLinksBulkActions'
import { BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor } from '@/components/app/Filters/filterSpec'
import { emptyLine, pagedQueryFrom } from '@/components/app/Filters/paging'
import { ListTable } from '@/components/app/ListTable'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'
import { SortableHeader } from '@/components/app/SortableHeader'
import { TablePanel } from '@/components/app/TablePanel'
import { Button } from '@/components/base/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import { mayMakeJoinLinks, maySeeJoinLinks } from '@/lib/access'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

type JoinLinksQuery = NonNullable<ApiQuery<'/v0/join-links/'>>

/** Links anybody holding one may sign up through: staff read, whoever may make them revokes and deletes them. */
export default async function JoinLinksPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeJoinLinks(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const specs = [
    filtersFor<JoinLinksQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:joinLinksSearchPlaceholder'),
    }),
    filtersFor<JoinLinksQuery>().boolean({
      name: 'is_revoked',
      label: t('auth:joinLinksRevokedFilter'),
      anyLabel: t('auth:peopleFilterAny'),
      yes: t('auth:joinLinkRevokedStatus'),
      no: t('auth:joinLinkOpenStatus'),
    }),
    filtersFor<JoinLinksQuery>().ordering({ name: 'ordering', fields: ['created_at', 'expires_at', 'label'] }),
  ]
  const { data } = await api.joinLinks(pagedQueryFrom(specs, asked))
  const links = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const makes = mayMakeJoinLinks(me)
  // A revoked link stays shut, so only open ones are picked.
  const open = links.filter((link) => !link.is_revoked).map((link) => link.id)
  // On the site itself, not admin.<domain>: whoever opens it has no account yet.
  const site = siblingOrigin(requestOrigin(await headers()), null)

  return (
    <AdminPage
      title={t('auth:joinLinksTitle')}
      description={t('auth:joinLinksHint')}
      actions={makes && <Button render={<Link href="/join-links/new" />}>{t('auth:joinLinkNew')}</Button>}
    >
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:joinLinksTitle')}>
        <BulkSelection ids={open}>
          <JoinLinksBulkActions />
          <ListTable
            rows={links.length}
            empty={emptyLine(specs, asked, t('auth:joinLinksEmpty'), t('auth:joinLinksNoMatches'))}
          >
            <TableHeader>
              <TableRow>
                {makes && (
                  <TableHead className="w-8">
                    <SelectAllBox label={t('auth:adminSelectAll')} />
                  </TableHead>
                )}
                <SortableHeader field="label" label={t('auth:joinLinksColumnLabel')} />
                <TableHead>{t('auth:joinLinksColumnLink')}</TableHead>
                <TableHead>{t('auth:joinLinksColumnUses')}</TableHead>
                <SortableHeader field="expires_at" label={t('auth:invitationsColumnExpires')} />
                {makes && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {links.map((link) => (
                <TableRow key={link.id}>
                  {makes && (
                    <TableCell>
                      {open.includes(link.id) && (
                        <RowBox id={link.id} label={t('auth:adminSelectRow', { name: link.label })} />
                      )}
                    </TableCell>
                  )}
                  <TableCell className="font-medium">
                    <Link href={`/join-links/${link.id}`} className="hover:underline">
                      {link.label}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {link.is_revoked ? (
                      t('auth:joinLinkRevokedStatus')
                    ) : (
                      <JoinLinkUrl
                        url={`${site}/auth/invitation/${link.token}`}
                        label={t('auth:joinLinkUrlLabel', { label: link.label })}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    {link.max_uses === null
                      ? link.redemption_count
                      : t('auth:joinLinkUsesOf', { used: link.redemption_count, allowed: link.max_uses })}
                  </TableCell>
                  <TableCell>
                    {link.expires_at ? when.format(new Date(link.expires_at)) : t('auth:staffTokensNever')}
                  </TableCell>
                  {makes && (
                    <TableCell>
                      <JoinLinkActions id={link.id} used={link.redemption_count > 0} revoked={link.is_revoked} />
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
