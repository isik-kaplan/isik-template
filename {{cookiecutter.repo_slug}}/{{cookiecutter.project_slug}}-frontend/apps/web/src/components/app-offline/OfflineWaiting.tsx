'use client'

import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { changeTitle, changedFields, pageOf, refusalOf } from '@/lib/offlineChanges'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import type { Entry } from '@isikk/core/sync'
import { usePendingWrites } from '@isikk/core/sync/react'
import { toast } from 'sonner'

// More than anybody reads through; the rest move up as these are settled.
const SHOWN = 50

/** Every change not sent yet: waiting, disagreeing with somebody else's, or refused, each with what can be done. */
export function OfflineWaiting({ copy }: { copy: DeviceCopy }) {
  const { t } = useClientTranslation(['auth'])
  const { counts, entries, conflicts, dead, ...act } = usePendingWrites(copy, { limit: SHOWN })
  const waiting = entries.filter(({ state }) => state !== 'conflict')
  const shown = waiting.length + conflicts.length + dead.length
  const more = counts.pending + counts.sending + counts.conflicts + counts.dead - shown

  async function cancel(seq: number) {
    if (!(await copy.discardPending(seq))) toast.info(t('auth:offlineCancelTooLate'))
  }

  const row = (entry: Entry, said: string, actions: ReactNode) => (
    <SettingsRow
      key={entry.seq}
      label={changeTitle(entry, t)}
      description={
        <>
          {changedFields(entry, t).map(({ field, label, mine, theirs }) => (
            <p key={field}>
              {entry.conflict
                ? t('auth:offlineConflictField', { label, mine, theirs })
                : t('auth:offlineChangedField', { label, value: mine })}
            </p>
          ))}
          <p>{said}</p>
          {pageOf(entry) && (
            <a href={pageOf(entry)!} className="underline underline-offset-4">
              {t('auth:offlineSeeNow')}
            </a>
          )}
        </>
      }
    >
      {actions}
    </SettingsRow>
  )

  return (
    <SettingsPanel title={t('auth:offlineWaitingTitle')} description={t('auth:offlineWaitingHint')}>
      {shown === 0 ? (
        <EmptyState>{t('auth:offlineWaitingNone')}</EmptyState>
      ) : (
        <SettingsRows>
          {conflicts.map((entry) =>
            row(
              entry,
              entry.conflict?.hidden ? t('auth:offlineConflictHidden') : t('auth:offlineConflict'),
              <>
                <Button variant="outline" size="sm" onClick={() => act.takeTheirs(entry.seq)}>
                  {entry.conflict?.hidden ? t('auth:offlineDiscard') : t('auth:offlineTakeTheirs')}
                </Button>
                {!entry.conflict?.hidden && (
                  <Button size="sm" onClick={() => act.keepMine(entry.seq)}>
                    {t('auth:offlineKeepMine')}
                  </Button>
                )}
              </>
            )
          )}
          {dead.map((letter) =>
            row(
              letter.entry,
              refusalOf(letter, t),
              <>
                <Button variant="outline" size="sm" onClick={() => act.discardDead(letter.entry.seq)}>
                  {t('auth:offlineDiscard')}
                </Button>
                <Button size="sm" onClick={() => act.retryDead(letter.entry.seq)}>
                  {t('auth:offlineRetry')}
                </Button>
              </>
            )
          )}
          {waiting.map((entry) =>
            row(
              entry,
              t('auth:offlineWaits'),
              <Button variant="outline" size="sm" onClick={() => cancel(entry.seq)}>
                {t('auth:offlineCancel')}
              </Button>
            )
          )}
        </SettingsRows>
      )}
      {more > 0 && <p className="px-5 py-3 text-sm text-muted-foreground">{t('auth:offlineMore', { count: more })}</p>}
    </SettingsPanel>
  )
}
