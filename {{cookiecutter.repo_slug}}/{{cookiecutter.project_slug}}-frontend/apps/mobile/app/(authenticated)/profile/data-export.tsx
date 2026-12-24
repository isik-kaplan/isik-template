import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { hasAnyToShow, isBeingPrepared, useDataExport } from '@/lib/useDataExport'

import { StyleSheet, View } from 'react-native'

/** Asking for a copy of one's own data, and saving it to the phone. */
export default function DataExport() {
  const { t, i18n } = useTranslation()
  const { standing, preparing, busy, told, ask, save } = useDataExport()

  if (!standing)
    return (
      <Screen testID="data-export-loading" back>
        {null}
      </Screen>
    )

  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const standingOf = (each: (typeof standing.exports)[number]) => {
    if (each.status === 'ready')
      return t('dataExportReady', { until: when.format(new Date(each.expires_at as string)) })
    return isBeingPrepared(each) ? t('dataExportPreparing') : t('dataExportFailed')
  }
  return (
    <Screen testID="data-export" back>
      <Heading testID="data-export-heading">{t('dataExportHeading')}</Heading>
      <Text testID="data-export-explained">
        {hasAnyToShow(standing) ? t('dataExportExplained', { count: standing.keep_days }) : t('dataExportOff')}
      </Text>
      {standing.exports.map((each) => {
        const asked = when.format(new Date(each.created_at))
        return (
          <ListRow key={each.id}>
            <View style={styles.about}>
              <Text testID={`data-export-asked-${each.id}`}>
                {each.by_staff ? t('dataExportByStaff', { when: asked }) : t('dataExportAsked', { when: asked })}
              </Text>
              <Text testID={`data-export-standing-${each.id}`}>{standingOf(each)}</Text>
            </View>
            {each.status === 'ready' && (
              <TextButton
                testID={`data-export-save-${each.id}`}
                label={t('dataExportDownload')}
                disabled={busy}
                onPress={() => void save(each)}
              />
            )}
          </ListRow>
        )
      })}
      {standing.enabled && (
        <>
          {standing.next_at && !preparing && (
            <Text testID="data-export-next">
              {t('dataExportNext', { when: when.format(new Date(standing.next_at)) })}
            </Text>
          )}
          <Button
            testID="data-export-ask"
            labelTestID="data-export-ask-label"
            disabled={busy || preparing || standing.next_at !== null}
            onPress={() => void ask()}
            label={t('dataExportAsk')}
          />
        </>
      )}
      {told === 'saved' && <Text testID="data-export-saved">{t('dataExportSaved')}</Text>}
      {told === 'notAsked' && <ErrorText testID="data-export-error">{t('dataExportError')}</ErrorText>}
      {told === 'notSaved' && <ErrorText testID="data-export-error">{t('dataExportSaveError')}</ErrorText>}
    </Screen>
  )
}

const styles = StyleSheet.create({ about: { flex: 1 } })
