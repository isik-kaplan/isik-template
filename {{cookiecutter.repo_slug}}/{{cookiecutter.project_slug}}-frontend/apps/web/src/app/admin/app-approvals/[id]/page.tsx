import { detailPage } from '@/components/app-admin/pages/detailPage'
import { ApplicationStatusBadge } from '@/components/app-applications/ApplicationStatusBadge'
import { ApprovalPanel } from '@/components/app-applications/ApprovalPanel'

import { approvalLabel } from '@/lib/applicationApproval'
import { DEVICE_GRANT, grantLabel } from '@/lib/applicationGrant'
import { describedScopes, scopeLabel } from '@/lib/oauthScopes'

import { applicationReviews } from '../resource'

/** One application under review: whose it is, where it signs people in to, and what it asks for. */
export default detailPage(applicationReviews, {
  load: async ({ api }) => (await api.delegatableScopes()).data ?? [],
  hint: ({ row }) => row.description,
  badge: ({ t, row }) => <ApplicationStatusBadge approval={row.approval} label={approvalLabel(row.approval, t)} />,
  fields: (show, { t, row, more: scopes }) => {
    const described = describedScopes(scopes)
    const listed = (names: string[]) =>
      names.map((scope) => scopeLabel(scope, t, described)).join(' · ') || t('auth:applicationNoScopes')
    return [
      show.text('owner', t('auth:applicationReviewsOwnerLabel')),
      show.text(
        ({ client_id }) => <span className="font-mono break-all">{client_id}</span>,
        t('auth:applicationClientId')
      ),
      show.text((app) => grantLabel(app.authorization_grant_type, t), t('auth:registerApplicationGrantLabel')),
      row.authorization_grant_type !== DEVICE_GRANT &&
        show.text(
          ({ redirect_uris }) => <span className="break-all">{redirect_uris.join(' · ')}</span>,
          t('auth:registerApplicationRedirectUrisLabel')
        ),
      show.text((app) => listed(app.requested_scopes), t('auth:applicationRequestedScopesLabel')),
      show.text((app) => listed(app.approved_scopes), t('auth:applicationApprovedScopes')),
    ]
  },
  children: ({ row, etag, more: scopes }) => (
    <section className="flex flex-col gap-3 border border-border bg-card p-4">
      <ApprovalPanel application={row} etag={etag} scopes={scopes} />
    </section>
  ),
})
