import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { InvitationsBulkActions } from '@/components/app-invitations/InvitationsBulkActions'
import { WithdrawInvitationButton } from '@/components/app-invitations/WithdrawInvitationButton'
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
import { mayInvite, maySeeInvitations } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

import type { ApiQuery, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type InvitationsQuery = NonNullable<ApiQuery<'/v0/invitations/'>>
type Invitation = ApiType<'DirectInvitation'>

/** Everybody invited by email, newest first: staff read, whoever may invite sends and withdraws. */
export default async function InvitationsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeInvitations(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  const asked = await searchParams
  const specs = [
    filtersFor<InvitationsQuery>().search({
      name: 'search',
      label: t('auth:adminSearch'),
      placeholder: t('auth:invitationsSearchPlaceholder'),
    }),
    filtersFor<InvitationsQuery>().on({
      name: 'status',
      label: t('auth:invitationsStatusFilter'),
      anyLabel: t('auth:peopleFilterAny'),
      options: [
        { value: 'pending', label: t('auth:invitationPending') },
        { value: 'accepted', label: t('auth:invitationAccepted') },
        { value: 'declined', label: t('auth:invitationDeclinedStatus') },
      ],
    }),
    filtersFor<InvitationsQuery>().ordering({ name: 'ordering', fields: ['created_at', 'expires_at', 'email'] }),
  ]
  const { data } = await api.invitations(pagedQueryFrom(specs, asked))
  const invitations = data?.results ?? []
  const paginator = await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const invites = mayInvite(me)
  // Only a pending invitation can be withdrawn, so only those are picked.
  const withdrawable = invitations.filter((each) => each.status === 'pending').map((each) => each.id)

  function standing(invitation: Invitation) {
    if (invitation.expired) return t('auth:invitationExpired')
    if (invitation.status === 'accepted') return t('auth:invitationAccepted')
    if (invitation.status === 'declined') return t('auth:invitationDeclinedStatus')
    return t('auth:invitationPending')
  }

  function carries(invitation: Invitation) {
    const rank = []
    // A superuser is staff's superset, so naming both would say less.
    if (invitation.grants_is_superuser) rank.push(t('auth:invitationGivesSuperuser'))
    else if (invitation.grants_is_staff) rank.push(t('auth:invitationGivesStaff'))
    const groups = invitation.grants_groups.length
      ? [t('auth:invitationGroupCount', { count: invitation.grants_groups.length })]
      : []
    // Counted, not listed: the invitation's own page names each one.
    const permissions = invitation.grants_permissions.length
      ? [t('auth:invitationPermissionCount', { count: invitation.grants_permissions.length })]
      : []
    return [...rank, ...permissions, ...groups].join(' · ') || t('auth:invitationCarriesNothing')
  }

  return (
    <AdminPage
      title={t('auth:invitationsTitle')}
      description={t('auth:invitationsHint')}
      actions={invites && <Button render={<Link href="/invitations/new" />}>{t('auth:invitationNew')}</Button>}
    >
      <ResourceFilters specs={specs} />
      <TablePanel title={t('auth:invitationsTitle')}>
        <BulkSelection ids={withdrawable}>
          <InvitationsBulkActions />
          <ListTable
            rows={invitations.length}
            empty={emptyLine(specs, asked, t('auth:invitationsEmpty'), t('auth:invitationsNoMatches'))}
          >
            <TableHeader>
              <TableRow>
                {invites && (
                  <TableHead className="w-8">
                    <SelectAllBox label={t('auth:adminSelectAll')} />
                  </TableHead>
                )}
                <SortableHeader field="email" label={t('auth:invitationsColumnEmail')} />
                <TableHead>{t('auth:invitationsColumnCarries')}</TableHead>
                <TableHead>{t('auth:invitationsColumnStatus')}</TableHead>
                <TableHead>{t('auth:invitationsColumnIssuedBy')}</TableHead>
                <SortableHeader field="expires_at" label={t('auth:invitationsColumnExpires')} />
                {invites && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invitation) => (
                <TableRow key={invitation.id}>
                  {invites && (
                    <TableCell>
                      {withdrawable.includes(invitation.id) && (
                        <RowBox id={invitation.id} label={t('auth:adminSelectRow', { name: invitation.email })} />
                      )}
                    </TableCell>
                  )}
                  <TableCell className="font-medium">
                    <Link href={`/invitations/${invitation.id}`} className="hover:underline">
                      {invitation.email}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{carries(invitation)}</TableCell>
                  <TableCell>{standing(invitation)}</TableCell>
                  <TableCell>{invitation.issued_by_name ?? t('auth:invitationIssuerGone')}</TableCell>
                  <TableCell>
                    {invitation.expires_at ? when.format(new Date(invitation.expires_at)) : t('auth:staffTokensNever')}
                  </TableCell>
                  {invites && (
                    <TableCell className="text-right">
                      {invitation.status === 'pending' && <WithdrawInvitationButton id={invitation.id} />}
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
