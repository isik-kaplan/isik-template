import { useEffect, useState } from 'react'

import { Button, ErrorText, Heading, Release, Screen, Text } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { storePage } from '@/lib/storePage'
import { look, useTheme } from '@/theme'

import app from '../../../package.json'
import { type ReleaseNotes, newerRelease } from '@isikk/core/changelog'
import { ActivityIndicator, Linking, Text as NativeText, StyleSheet, View } from 'react-native'

type Shown = readonly ReleaseNotes[] | 'loading' | 'failed'

/** What each release brings, newest first, with the one this phone runs marked and a newer one pointed out. */
export default function WhatsNew() {
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  const [shown, setShown] = useState<Shown>('loading')
  // The bundle's own version: app.config.ts gives the store build the same one.
  const mine = app.version

  useEffect(() => {
    void getApi()
      .releaseNotes(i18n.language)
      .then(({ data }) => setShown(data ?? 'failed'))
  }, [i18n.language])

  // A release's date is a day, not a moment: read in UTC it stays the day it was written.
  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' })
  let body
  if (shown === 'loading') body = <ActivityIndicator testID="whats-new-loading" />
  else if (shown === 'failed') body = <ErrorText>{t('whatsNewUnavailable')}</ErrorText>
  else if (shown.length === 0) body = <Text muted>{t('whatsNewEmpty')}</Text>
  else {
    const newer = newerRelease(shown, mine)
    const store = storePage()
    body = (
      <>
        {newer && (
          <View testID="whats-new-update" style={look.panel(theme)}>
            <View testID="whats-new-update-said" style={styles.said}>
              <Text testID="whats-new-update-version">{t('whatsNewUpdate', { version: newer.version })}</Text>
              <Text testID="whats-new-update-mine" muted>
                {t(store ? 'whatsNewMine' : 'whatsNewMineNoStore', { mine })}
              </Text>
            </View>
            {store && (
              <Button
                testID="whats-new-update-open"
                label={t('whatsNewOpenStore')}
                onPress={() => Linking.openURL(store)}
              />
            )}
          </View>
        )}
        <View>
          {shown.map((release) => (
            <Release
              key={release.version}
              release={release}
              day={day.format(new Date(release.date))}
              marked={release.version === mine}
            >
              {release.version === mine && <NativeText style={look.tag(theme)}>{t('whatsNewOnThisPhone')}</NativeText>}
            </Release>
          ))}
        </View>
      </>
    )
  }

  return (
    <Screen testID="whats-new" back>
      <Heading>{t('whatsNewTitle')}</Heading>
      {body}
    </Screen>
  )
}

const styles = StyleSheet.create({
  said: { flex: 1 },
})
