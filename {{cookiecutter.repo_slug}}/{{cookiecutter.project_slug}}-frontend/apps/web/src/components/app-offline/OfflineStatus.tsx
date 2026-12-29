'use client'

import { useState, useSyncExternalStore } from 'react'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Button, buttonVariants } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { readKept } from '@/lib/offlineKept'
import { safeNext } from '@/lib/reauthentication'
import { LOGIN_PATH } from '@/lib/sessionChannel'
import { useWhen } from '@/lib/useDays'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import type { SyncProgress } from '@isikk/core/sync'
import { useSyncProgress, useSyncStatus } from '@isikk/core/sync/react'
import { toast } from 'sonner'

const never = () => () => {}

function progressLine(progress: SyncProgress, t: Translate): string {
  if (progress.phase === 'push') return t('auth:offlineSending', { sent: progress.sent, total: progress.total })
  return t('auth:offlineReceiving', { received: progress.received })
}

/** How fresh the copy is and whether the site can be reached, with the way to bring it up to date. */
export function OfflineStatus({ copy }: { copy: DeviceCopy }) {
  const { t } = useClientTranslation(['auth'])
  const { moment } = useWhen()
  const { online, paused } = useSyncStatus(copy)
  const progress = useSyncProgress(copy)
  const [updating, setUpdating] = useState(false)
  // The page that couldn't be reached. Not in the server's answer, which was stored before there was one.
  const from = useSyncExternalStore(
    never,
    () => new URLSearchParams(window.location.search).get('from'),
    () => null
  )
  const synced = readKept()?.synced

  async function update() {
    setUpdating(true)
    try {
      await copy.syncFully()
    } catch {
      toast.error(t('auth:offlineUpdateError'))
    }
    setUpdating(false)
  }

  return (
    <SettingsPanel
      title={online ? t('auth:offlineOnline') : t('auth:offlineOffline')}
      description={
        synced
          ? t('auth:offlineSynced', {
              when: moment(new Date(synced)),
            })
          : t('auth:offlineNeverSynced')
      }
      actions={
        <>
          {from && (
            // A full load, as the first try was.
            <a href={safeNext(from)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {t('auth:offlineTryAgain')}
            </a>
          )}
          <Button size="sm" disabled={updating || paused !== null} onClick={update}>
            {t('auth:offlineUpdate')}
          </Button>
        </>
      }
    >
      {(progress || paused) && (
        <SettingsPanelBody className="text-sm">
          {progress && <p role="status">{progressLine(progress, t)}</p>}
          {paused === 'unauthorized' && (
            <p role="alert">
              {t('auth:offlineSignedOut')}{' '}
              <a href={`${LOGIN_PATH}?next=/offline`} className="underline underline-offset-4">
                {t('auth:offlineSignIn')}
              </a>
            </p>
          )}
          {paused && paused !== 'unauthorized' && <p role="alert">{t('auth:offlineOutOfDate')}</p>}
        </SettingsPanelBody>
      )}
    </SettingsPanel>
  )
}
