'use client'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'

import { useClientTranslation } from '@/i18n/client'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Every time support signed in as the person: who, when, and whether it is still going. Theirs to see, not to
 *  refuse; ending the session itself is a sign-out like any other. */
export function SupportSessionsList({ sessions }: { sessions: ApiType<'SupportSession'>[] }) {
  const { t } = useClientTranslation(['auth'])
  const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <SettingsPanel title={t('auth:supportSessionsTitle')} description={t('auth:supportSessionsHint')}>
      <SettingsRows>
        {sessions.map((session) => (
          <SettingsRow
            key={session.id}
            label={session.impersonator_label}
            description={
              session.ended_at
                ? t('auth:supportSessionsEnded', {
                    started: when.format(new Date(session.created_at)),
                    ended: when.format(new Date(session.ended_at)),
                  })
                : t('auth:supportSessionsStarted', { started: when.format(new Date(session.created_at)) })
            }
            badges={!session.ended_at && <Badge variant="destructive">{t('auth:supportSessionsOngoing')}</Badge>}
          />
        ))}
      </SettingsRows>
    </SettingsPanel>
  )
}
