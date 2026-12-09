import { notFound } from 'next/navigation'

import { ApplicationLifecycle } from '@/components/app-applications/ApplicationLifecycle'
import { ApplicationStatusBadge } from '@/components/app-applications/ApplicationStatusBadge'
import { EditApplicationForm } from '@/components/app-applications/EditApplicationForm'
import { RotateSecretPanel } from '@/components/app-applications/RotateSecretPanel'
import { PageTitle } from '@/components/app/PageTitle'
import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'

import { sUseTranslation } from '@/i18n'
import { approvalLabel } from '@/lib/applicationApproval'
import { grantLabel } from '@/lib/applicationGrant'
import { describedScopes, scopeLabel } from '@/lib/oauthScopes'
import { serverApi } from '@/lib/serverApi'

import { etagOf } from '@{{ cookiecutter.repo_slug }}/api'

/** One application its owner registered: how it signs people in, what it may do, and its lifecycle. */
export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: application, response }, { data: scopes }] = await Promise.all([
    api.oauthApplication(Number(id)),
    api.delegatableScopes(),
  ])
  if (!application) notFound()
  const { t } = await sUseTranslation(['auth'])
  const etag = etagOf(response)
  const offered = scopes ?? []
  const described = describedScopes(offered)
  const waiting = (application.requested_scopes ?? []).filter((scope) => !application.approved_scopes.includes(scope))

  const back = { href: '/applications', label: t('auth:applicationsBack') }
  return (
    <>
      <PageTitle
        description={application.description}
        back={back}
        badge={
          <ApplicationStatusBadge approval={application.approval} label={approvalLabel(application.approval, t)} />
        }
      >
        {application.name}
      </PageTitle>
      <SettingsPanel title={t('auth:applicationOverviewTitle')}>
        <dl className="divide-y divide-border text-sm">
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-5 py-3">
            <dt className="text-muted-foreground">{t('auth:applicationClientId')}</dt>
            <dd className="font-mono break-all">{application.client_id}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-5 py-3">
            <dt className="text-muted-foreground">{t('auth:registerApplicationGrantLabel')}</dt>
            {/* Always answered, though the API document cannot say so of a field a request may leave out. */}
            <dd>{grantLabel(application.authorization_grant_type ?? 'authorization-code', t)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-5 py-3">
            <dt className="text-muted-foreground">{t('auth:applicationApprovedScopes')}</dt>
            <dd>
              {application.approved_scopes.length === 0
                ? t('auth:applicationNoScopes')
                : application.approved_scopes.map((scope) => scopeLabel(scope, t, described)).join(' · ')}
            </dd>
          </div>
        </dl>
        {waiting.length > 0 && (
          <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
            {t('auth:applicationWaitingScopes', {
              scopes: waiting.map((scope) => scopeLabel(scope, t, described)).join(' · '),
            })}
          </p>
        )}
      </SettingsPanel>
      <SettingsPanel title={t('auth:applicationSettingsTitle')}>
        <SettingsPanelBody>
          <EditApplicationForm application={application} etag={etag} scopes={offered} />
        </SettingsPanelBody>
      </SettingsPanel>
      {application.client_type === 'confidential' && (
        <SettingsPanel title={t('auth:applicationSecretTitle')}>
          <SettingsPanelBody>
            <RotateSecretPanel applicationId={application.id} clientId={application.client_id} />
          </SettingsPanelBody>
        </SettingsPanel>
      )}
      <SettingsPanel title={t('auth:applicationLifecycleTitle')}>
        <SettingsPanelBody>
          <ApplicationLifecycle application={application} etag={etag} />
        </SettingsPanelBody>
      </SettingsPanel>
    </>
  )
}
