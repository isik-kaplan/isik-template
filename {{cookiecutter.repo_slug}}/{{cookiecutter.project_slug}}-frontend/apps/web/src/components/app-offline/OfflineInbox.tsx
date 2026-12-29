'use client'

import { messageOf } from '@/components/app-auth/NotificationRow'
import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useWhen } from '@/lib/useDays'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { useLiveQuery } from '@isikk/core/sync/react'

const SHOWN = 50

/** The latest of the inbox, from the device. */
export function OfflineInbox({ copy }: { copy: DeviceCopy }) {
  const { t } = useClientTranslation(['auth'])
  const { moment } = useWhen()
  const { data: items = [] } = useLiveQuery(
    copy,
    (held) => held.query('inbox', { index: ['created_at'], reverse: true, limit: SHOWN }),
    [],
    { models: ['inbox'] }
  )
  return (
    <SettingsPanel title={t('auth:profileNotificationsInboxTitle')}>
      {items.length === 0 ? (
        <EmptyState>{t('auth:profileNotificationsEmpty')}</EmptyState>
      ) : (
        <SettingsRows>
          {items.map((item) => (
            <SettingsRow
              key={item.id}
              label={<span className={item.read_at ? 'font-normal' : undefined}>{messageOf(item, t)}</span>}
              description={moment(item.created_at)}
            >
              {!item.read_at && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => copy.update('inbox', item.id, { read_at: new Date().toISOString() })}
                >
                  {t('auth:profileNotificationsMarkRead')}
                </Button>
              )}
            </SettingsRow>
          ))}
        </SettingsRows>
      )}
    </SettingsPanel>
  )
}
