import { useState } from 'react'

import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import type en from '@/lib/locales/en.json'
import { cancelWaiting, useDeviceCopy } from '@/lib/offline'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { detailOf, messagesOf, toFormErrors } from '@isikk/core/drf'
import type { DeadLetter, Entry, Row, SyncProgress } from '@isikk/core/sync'
import { useLiveQuery, usePendingWrites, useSyncProgress, useSyncStatus } from '@isikk/core/sync/react'
import { StyleSheet, View } from 'react-native'

const FIELD_LABELS: Record<string, keyof typeof en> = {
  first_name: 'profileDetailsFirstNameLabel',
  last_name: 'profileDetailsLastNameLabel',
  username: 'profileDetailsUsernameLabel',
}

/** Going offline and back, and what waits on this phone: to cancel, to choose between, or to try again. */
export default function WorkingOffline() {
  const { t } = useTranslation()
  const copy = useDeviceCopy()
  return (
    <Screen testID="offline" back>
      <Heading testID="offline-heading">{t('offlineHeading')}</Heading>
      {copy ? <Copy copy={copy} /> : <Text testID="offline-off">{t('offlineOff')}</Text>}
    </Screen>
  )
}

function Copy({ copy }: { copy: DeviceCopy }) {
  const { t } = useTranslation()
  const { mode } = useSyncStatus(copy)
  const progress = useSyncProgress(copy)
  const { entries, conflicts, dead, loading, takeTheirs, keepMine, retryDead, discardDead } = usePendingWrites(copy)
  const { data: inbox } = useLiveQuery(copy, (from) => from.query('inbox'), [])
  const [switching, setSwitching] = useState(false)
  const [told, setTold] = useState<'notReached' | 'beingSent' | undefined>()

  async function turn(act: () => Promise<unknown>) {
    setSwitching(true)
    setTold(undefined)
    await act().catch(() => setTold('notReached'))
    setSwitching(false)
  }
  const comeBack = async () => {
    await copy.goOnline()
    await copy.syncFully()
  }
  async function cancel(seq: number) {
    setTold((await cancelWaiting(copy, seq)) ? undefined : 'beingSent')
  }
  // Pressed twice, or settled meanwhile: the list already shows what became of it.
  const settle = (act: Promise<void>) => void act.catch(() => undefined)

  const said = (value: unknown) => (value ? String(value) : t('profileDetailsUnset'))
  const fieldsOf = (row: Row) =>
    Object.keys(row)
      .filter((field) => field in FIELD_LABELS)
      .map((field) => t('offlineField', { field: t(FIELD_LABELS[field]), value: said(row[field]) }))
      .join('\n')
  const whatOf = ({ model, id }: Entry) => {
    if (model === 'profile') return t('offlineNames')
    const item = inbox?.find((each) => each.id === id)
    return item ? t('offlineRead', { message: item.message ?? item.kind }) : t('offlineReadGone')
  }
  const whyOf = ({ reason, errors }: DeadLetter) => {
    if (reason !== 'rejected') return t('offlineGone')
    return messagesOf(toFormErrors(errors)) ?? detailOf(errors) ?? t('offlineRefused')
  }
  const waiting = entries.filter(({ state }) => state !== 'conflict')

  return (
    <>
      <Text testID="offline-explained">{t('offlineExplained')}</Text>
      <Text testID="offline-mode">{mode === 'offline' ? t('offlineModeOffline') : t('offlineModeOnline')}</Text>
      <Button
        testID="offline-switch"
        labelTestID="offline-switch-label"
        disabled={switching}
        onPress={() => void turn(mode === 'offline' ? comeBack : copy.goOffline)}
        label={mode === 'offline' ? t('offlineGoOnline') : t('offlineGoOffline')}
      />
      {progress && <Text testID="offline-progress">{progressOf(progress, t)}</Text>}
      {told === 'notReached' && <ErrorText testID="offline-error">{t('offlineNotReached')}</ErrorText>}

      {conflicts.map((entry) => {
        const { seq, body, conflict } = entry as Required<Entry>
        const theirs = Object.fromEntries(Object.keys(body).map((field) => [field, conflict.current[field]]))
        return (
          <ListRow key={seq} testID={`offline-conflict-${seq}`}>
            <View style={styles.about}>
              <Text>{t('offlineConflict')}</Text>
              <Text testID={`offline-mine-${seq}`}>{t('offlineMine', { fields: fieldsOf(body) })}</Text>
              <Text testID={`offline-theirs-${seq}`}>{t('offlineTheirs', { fields: fieldsOf(theirs) })}</Text>
              <TextButton
                testID={`offline-keep-${seq}`}
                label={t('offlineKeepMine')}
                onPress={() => settle(keepMine(seq))}
              />
              <TextButton
                testID={`offline-take-${seq}`}
                label={t('offlineTakeTheirs')}
                onPress={() => settle(takeTheirs(seq))}
              />
            </View>
          </ListRow>
        )
      })}

      {dead.map((letter) => {
        const { entry } = letter
        return (
          <ListRow key={entry.seq} testID={`offline-refused-${entry.seq}`}>
            <View style={styles.about}>
              <Text testID={`offline-refused-what-${entry.seq}`}>{whatOf(entry)}</Text>
              <Text testID={`offline-refused-fields-${entry.seq}`}>{fieldsOf(entry.body as Row)}</Text>
              <Text testID={`offline-refused-why-${entry.seq}`}>{t('offlineNotSaved', { why: whyOf(letter) })}</Text>
              <TextButton
                testID={`offline-retry-${entry.seq}`}
                label={t('offlineRetry')}
                onPress={() => settle(retryDead(entry.seq))}
              />
              <TextButton
                testID={`offline-discard-${entry.seq}`}
                label={t('offlineDiscard')}
                onPress={() => settle(discardDead(entry.seq))}
              />
            </View>
          </ListRow>
        )
      })}

      {waiting.map((entry) => (
        <ListRow key={entry.seq} testID={`offline-waiting-${entry.seq}`}>
          <View style={styles.about}>
            <Text testID={`offline-what-${entry.seq}`}>{whatOf(entry)}</Text>
            <Text testID={`offline-fields-${entry.seq}`}>{fieldsOf(entry.body as Row)}</Text>
            <Text testID={`offline-note-${entry.seq}`} muted>
              {t('offlineWaitingNote')}
            </Text>
          </View>
          <TextButton
            testID={`offline-cancel-${entry.seq}`}
            label={t('offlineCancel')}
            onPress={() => void cancel(entry.seq)}
          />
        </ListRow>
      ))}
      {waiting.length > 0 && (
        <Text testID="offline-cancel-hint" muted>
          {t('offlineCancelHint')}
        </Text>
      )}
      {told === 'beingSent' && <ErrorText testID="offline-error">{t('offlineBeingSent')}</ErrorText>}
      {!loading && entries.length + dead.length === 0 && (
        <Text testID="offline-nothing" muted>
          {t('offlineNothing')}
        </Text>
      )}
    </>
  )
}

function progressOf(progress: SyncProgress, t: ReturnType<typeof useTranslation>['t']): string {
  if (progress.phase === 'push') return t('offlineSending', { sent: progress.sent, total: progress.total })
  return t('offlineFetching', { received: progress.received })
}

const styles = StyleSheet.create({ about: { flex: 1 } })
