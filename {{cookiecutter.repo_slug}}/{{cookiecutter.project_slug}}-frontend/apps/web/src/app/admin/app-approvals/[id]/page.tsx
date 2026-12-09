import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ApplicationStatusBadge } from '@/components/app-applications/ApplicationStatusBadge'
import { ApprovalPanel } from '@/components/app-applications/ApprovalPanel'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { sUseTranslation } from '@/i18n'
import { mayReviewApplications } from '@/lib/access'
import { approvalLabel } from '@/lib/applicationApproval'
import { DEVICE_GRANT, grantLabel } from '@/lib/applicationGrant'
import { describedScopes, scopeLabel } from '@/lib/oauthScopes'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One application under review: whose it is, where it signs people in to, and what it asks for. */
export default async function ApplicationReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: application, response }, { data: scopes }] = await Promise.all([
    api.me(),
    api.oauthApplicationReview(Number(id)),
    api.delegatableScopes(),
  ])
  if (!me || !application || !mayReviewApplications(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const offered = scopes ?? []
  const described = describedScopes(offered)
  const listed = (names: string[]) =>
    names.length === 0
      ? t('auth:applicationNoScopes')
      : names.map((scope) => scopeLabel(scope, t, described)).join(' · ')

  const back = { href: '/app-approvals', label: t('auth:applicationReviewsBack') }
  return (
    <AdminPage
      title={application.name}
      description={application.description}
      back={back}
      badge={<ApplicationStatusBadge approval={application.approval} label={approvalLabel(application.approval, t)} />}
    >
      <DetailPanel>
        <DetailRow label={t('auth:applicationReviewsOwnerLabel')}>{application.owner}</DetailRow>
        <DetailRow label={t('auth:applicationClientId')}>
          <span className="font-mono break-all">{application.client_id}</span>
        </DetailRow>
        <DetailRow label={t('auth:registerApplicationGrantLabel')}>
          {grantLabel(application.authorization_grant_type, t)}
        </DetailRow>
        {application.authorization_grant_type !== DEVICE_GRANT && (
          <DetailRow label={t('auth:registerApplicationRedirectUrisLabel')}>
            <span className="break-all">{application.redirect_uris.join(' · ')}</span>
          </DetailRow>
        )}
        <DetailRow label={t('auth:applicationRequestedScopesLabel')}>{listed(application.requested_scopes)}</DetailRow>
        <DetailRow label={t('auth:applicationApprovedScopes')}>{listed(application.approved_scopes)}</DetailRow>
      </DetailPanel>
      <section className="flex flex-col gap-3 border border-border bg-card p-4">
        <ApprovalPanel application={application} etag={etagOf(response)} scopes={offered} />
      </section>
    </AdminPage>
  )
}
