'use client'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'

import { useClientTranslation } from '@/i18n/client'
import { useWhen } from '@/lib/useDays'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Every time support signed in as the person: who, when, and whether it is still going. Theirs to see, not to
 *  refuse; ending the session itself is a sign-out like any other. */
export function SupportSessionsList({ sessions }: { sessions: ApiType<'SupportSession'>[] }) {
  const { t } = useClientTranslation(['auth'])
  const { moment } = useWhen()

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
                    started: moment(session.created_at),
                    ended: moment(session.ended_at),
                  })
                : t('auth:supportSessionsStarted', { started: moment(session.created_at) })
            }
            badges={!session.ended_at && <Badge variant="destructive">{t('auth:supportSessionsOngoing')}</Badge>}
          />
        ))}
      </SettingsRows>
    </SettingsPanel>
  )
}
