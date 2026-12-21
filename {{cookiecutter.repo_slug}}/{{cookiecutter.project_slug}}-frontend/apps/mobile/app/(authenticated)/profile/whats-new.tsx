import { useEffect, useState } from 'react'

import { ErrorText, Heading, Screen, Text } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

import app from '../../../package.json'
import { type ReleaseNotes, newerRelease } from '@isikk/core/changelog'
import { ActivityIndicator, View } from 'react-native'

type Shown = readonly ReleaseNotes[] | 'loading' | 'failed'

/** What each release brings, newest first, with the one this phone runs marked and a newer one pointed out. */
export default function WhatsNew() {
  const { t, i18n } = useTranslation()
  const [shown, setShown] = useState<Shown>('loading')
  // The bundle's own version: app.config.ts gives the store build the same one.
  const mine = app.version

  useEffect(() => {
    void getApi()
      .releaseNotes(i18n.language)
      .then(({ data }) => setShown(data ?? 'failed'))
  }, [i18n.language])

  // A release's date is a day, not a moment: read in UTC it stays the day it was written.
  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' })
  let body
  if (shown === 'loading') body = <ActivityIndicator testID="whats-new-loading" />
  else if (shown === 'failed') body = <ErrorText>{t('whatsNewUnavailable')}</ErrorText>
  else if (shown.length === 0) body = <Text muted>{t('whatsNewEmpty')}</Text>
  else {
    const newer = newerRelease(shown, mine)
    body = (
      <>
        {newer && <Text testID="whats-new-update">{t('whatsNewUpdate', { version: newer.version, mine })}</Text>}
        {shown.map((release) => (
          <View key={release.version} testID={`release-${release.version}`}>
            <Heading>{t('whatsNewVersion', { version: release.version })}</Heading>
            <Text muted>
              {day.format(new Date(release.date)) + (release.version === mine ? ` · ${t('whatsNewOnThisPhone')}` : '')}
            </Text>
            {release.notes.map((note) => (
              <Text key={note}>{`·  ${note}`}</Text>
            ))}
          </View>
        ))}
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
