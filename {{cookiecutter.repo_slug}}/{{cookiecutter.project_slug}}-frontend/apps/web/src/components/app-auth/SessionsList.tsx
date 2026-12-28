'use client'

import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { formatUserAgent } from '@/lib/formatUserAgent'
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
  const { sessions, others, pending, revoke } = useSessions(initialSessions)

  return (
    <SettingsPanel
      title={t('auth:profileSessionsPanelTitle')}
      description={t('auth:profileSessionsPanelHint')}
      actions={
        others.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={pending !== null}
            onClick={() => revoke({ ids: others.map((session) => session.id), others: true })}
          >
            {t('auth:profileSessionsRevokeOthersAction', { count: others.length })}
          </Button>
        )
      }
    >
      <SettingsRows>
        {sessions.map((session) => {
          const device = formatUserAgent(session.user_agent)
          const isPending = pending?.includes(session.id) ?? false

          return (
            <li key={session.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
              {/* min-w-0 is what lets the truncate below actually engage inside a flex row. */}
              <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium" title={device.raw || undefined}>
                    {device.name ?? t('auth:profileSessionsUnknownDevice')}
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
                    date: toDate(session.created_at, 'seconds').toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    }),
                  })}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => revoke({ ids: [session.id], others: false })}
              >
                {isPending ? t('auth:profileSessionsRevoking') : t('auth:profileSessionsRevokeAction')}
              </Button>
            </li>
          )
        })}
      </SettingsRows>
    </SettingsPanel>
  )
}
