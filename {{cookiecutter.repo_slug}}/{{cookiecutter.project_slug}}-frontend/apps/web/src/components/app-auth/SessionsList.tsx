'use client'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'

import { useClientTranslation } from '@/i18n/client'
import { formatUserAgent } from '@/lib/formatUserAgent'
import { useWhen } from '@/lib/useDays'
import { type Session, useSessions } from '@/lib/useSessions'

import { toDate } from '@isikk/core'

export type SessionsListProps = {
  initialSessions: Session[]
{%- if cookiecutter.impersonation != "excluded" %}
  // Session id -> who from support it is, for the sessions support signed in as this person.
  supportBy?: Record<number, string>
{%- endif %}
}

export function SessionsList({ initialSessions{% if cookiecutter.impersonation != "excluded" %}, supportBy = {}{% endif %} }: SessionsListProps) {
  const { t } = useClientTranslation(['auth'])
  const { date } = useWhen()
  const { sessions, others, pending, revoke } = useSessions(initialSessions)

  return (
    <SettingsPanel
      title={t('auth:profileSessionsPanelTitle')}
      description={t('auth:profileSessionsPanelHint')}
      actions={
        others.length > 0 && (
          <ConfirmButton
            label={t('auth:profileSessionsRevokeOthersAction', { count: others.length })}
            title={t('auth:profileSessionsRevokeOthersTitle')}
            hint={t('auth:profileSessionsRevokeOthersHint')}
            destructive
            disabled={pending !== null}
            onConfirm={() => revoke({ ids: others.map((session) => session.id), others: true })}
          />
        )
      }
    >
      <SettingsRows>
        {sessions.map((session) => {
          const device = formatUserAgent(session.user_agent)
          const name = device.name ?? t('auth:profileSessionsUnknownDevice')
          const isPending = pending?.includes(session.id) ?? false

          return (
            <li key={session.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
              {/* min-w-0 is what lets the truncate below actually engage inside a flex row. */}
              <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium" title={device.raw || undefined}>
                    {name}
                  </span>
                  {session.is_current && <Badge variant="default">{t('auth:profileSessionsCurrentBadge')}</Badge>}
{%- if cookiecutter.impersonation != "excluded" %}
                  {supportBy[session.id] && (
                    <Badge variant="destructive">
                      {t('auth:profileSessionsSupportBadge', { name: supportBy[session.id] })}
                    </Badge>
                  )}
{%- endif %}
                </div>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {t('auth:profileSessionsMeta', {
                    ip: session.ip,
                    date: date(toDate(session.created_at, 'seconds')),
                  })}
                </span>
              </div>
              <ConfirmButton
                label={isPending ? t('auth:profileSessionsRevoking') : t('auth:profileSessionsRevokeAction')}
                title={t('auth:profileSessionsRevokeTitle', { name })}
                hint={t(session.is_current ? 'auth:profileSessionsRevokeThisHint' : 'auth:profileSessionsRevokeHint')}
                destructive
                disabled={isPending}
                onConfirm={() => revoke({ ids: [session.id], others: false })}
              />
            </li>
          )
        })}
      </SettingsRows>
    </SettingsPanel>
  )
}
