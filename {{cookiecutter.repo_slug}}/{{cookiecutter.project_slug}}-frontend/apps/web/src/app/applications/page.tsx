import Link from 'next/link'

import { ApplicationStatusBadge } from '@/components/app-applications/ApplicationStatusBadge'
import { EmptyState } from '@/components/app/EmptyState'
import { PageTitle } from '@/components/app/PageTitle'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { sUseTranslation } from '@/i18n'
import { approvalLabel } from '@/lib/applicationApproval'
import { serverApi } from '@/lib/serverApi'

import brand from '@{{ cookiecutter.repo_slug }}/brand/brand.json'

/** The applications the signed-in person registered so their users can sign in with this project. */
export default async function ApplicationsPage() {
  const { t } = await sUseTranslation(['auth'])
  const { data } = await (await serverApi()).oauthApplications()
  const applications = data?.results ?? []

  return (
    <>
      <PageTitle description={t('auth:applicationsHint', { project: brand.name })}>
        {t('auth:applicationsTitle')}
      </PageTitle>
      <SettingsPanel
        title={t('auth:applicationsPanelTitle')}
        actions={
          <Button variant="outline" size="sm" render={<Link href="/applications/new" />}>
            {t('auth:applicationsRegister')}
          </Button>
        }
      >
        {applications.length === 0 ? (
          <EmptyState>{t('auth:applicationsEmpty')}</EmptyState>
        ) : (
          <SettingsRows>
            {applications.map((application) => (
              <li key={application.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4">
                <Link
                  href={`/applications/${application.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {application.name}
                </Link>
                <ApplicationStatusBadge
                  approval={application.approval}
                  label={approvalLabel(application.approval, t)}
                />
                <span className="w-full truncate font-mono text-xs text-muted-foreground">{application.client_id}</span>
              </li>
            ))}
          </SettingsRows>
        )}
      </SettingsPanel>
    </>
  )
}
