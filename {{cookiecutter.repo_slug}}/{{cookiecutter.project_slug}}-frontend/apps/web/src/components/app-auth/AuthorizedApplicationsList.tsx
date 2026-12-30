'use client'

import { useState } from 'react'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'

import { useClientTranslation } from '@/i18n/client'
import { scopeLabel } from '@/lib/oauthScopes'
import { useWhen } from '@/lib/useDays'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type AuthorizedApplicationsListProps = {
  initialApplications: ApiType<'AuthorizedApplication'>[]
  // The backend's wording of the permissions an application may act with - see scopeLabel.
  described?: Record<string, string>
}

/** The applications this person let into their account, and a way to shut each one out again. */
export function AuthorizedApplicationsList({ initialApplications, described = {} }: AuthorizedApplicationsListProps) {
  const { t } = useClientTranslation(['auth'])
  const { date } = useWhen()
  const [applications, setApplications] = useState(initialApplications)

  const forget = (id: number) => setApplications((current) => current.filter((application) => application.id !== id))

  return (
    <SettingsPanel
      title={t('auth:profileAuthorizedApplicationsTitle')}
      description={t('auth:profileAuthorizedApplicationsHint')}
    >
      {applications.length === 0 ? (
        <EmptyState>{t('auth:profileAuthorizedApplicationsEmpty')}</EmptyState>
      ) : (
        <SettingsRows>
          {applications.map((application) => (
            <li key={application.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
              <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                <span className="truncate font-medium">{application.name}</span>
                <span className="text-sm text-muted-foreground">
                  {application.scopes.map((scope) => scopeLabel(scope, t, described)).join(' · ')}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {t('auth:profileAuthorizedApplicationsSince', {
                    date: date(application.granted_at),
                  })}
                </span>
              </div>
              <RevokeAccess id={application.id} name={application.name} onRevoked={forget} />
            </li>
          ))}
        </SettingsRows>
      )}
    </SettingsPanel>
  )
}

function RevokeAccess({ id, name, onRevoked }: { id: number; name: string; onRevoked: (id: number) => void }) {
  const { t } = useClientTranslation(['auth'])
  const { run, isRunning } = usePageAct(
    'authorized-applications:revoke',
    (api, asked: number, { key }) => api.revokeAuthorizedApplication(asked, key),
    {
      said: () => ({
        done: t('auth:profileAuthorizedApplicationsRevoked'),
        failed: t('auth:profileAuthorizedApplicationsRevokeError'),
      }),
      onDone: (_, asked) => {
        onRevoked(asked)
        return false
      },
    }
  )
  return (
    <ConfirmButton
      label={t('auth:profileAuthorizedApplicationsRevokeAction')}
      title={t('auth:profileAuthorizedApplicationsRevokeTitle', { name })}
      hint={t('auth:profileAuthorizedApplicationsRevokeHint')}
      destructive
      disabled={isRunning}
      onConfirm={() => run(id)}
    />
  )
}
