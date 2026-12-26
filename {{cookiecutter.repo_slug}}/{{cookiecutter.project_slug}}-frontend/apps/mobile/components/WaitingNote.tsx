import { useTranslation } from '@/lib/i18n'

import { Text } from './Text'
import type { Entry } from '@isikk/core/sync'

/** Says that a change of this row is still on the phone. */
export function WaitingNote({ testID, entries }: { testID: string; entries: Entry[] }) {
  const { t } = useTranslation()
  if (entries.length === 0) return null
  const asks = entries.some(({ state }) => state === 'conflict')
  return (
    <Text testID={testID} muted>
      {asks ? t('offlineConflictNote') : t('offlineWaitingNote')}
    </Text>
  )
}
