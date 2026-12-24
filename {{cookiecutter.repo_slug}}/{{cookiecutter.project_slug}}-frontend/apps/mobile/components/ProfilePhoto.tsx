import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { apiOrigin } from '@/lib/config'
import { useTranslation } from '@/lib/i18n'
import { personLabel } from '@/lib/names'
import { sessionHeaders } from '@/lib/session'
import { radii, spacing } from '@/theme'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { ErrorText } from './ErrorText'
import { TextButton } from './TextButton'
import { etagOf, freshIdempotencyKey, ifMatch, isPreconditionFailed } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'
import { File } from 'expo-file-system'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { Image, StyleSheet, View } from 'react-native'

type Me = ApiType<'User'>
type Refusal = { photo?: { code: string }[]; current?: Me | null }
type Api = ReturnType<typeof getApi>

/** The signed-in person's photo, and changing it. Saved on its own, at once, under the version the names are saved
 *  under too, so `onSaved` hands on the account and its new version. */
export function ProfilePhoto({
  me,
  etag,
  onSaved,
}: {
  me: Me
  etag: string
  onSaved: (me: Me, etag: string | null) => void
}) {
  const { t } = useTranslation()
  const isMounted = useIsMounted()
  const [headers, setHeaders] = useState<Record<string, string> | undefined>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | undefined>()

  // The API serves a photo to a session only, and an image is loaded outside the API client.
  useEffect(() => {
    // A locked keychain: there is no session to load it as.
    sessionHeaders().then(setHeaders, () => undefined)
  }, [])

  async function save(change: (version: Parameters<Api['removePhoto']>[0]) => ReturnType<Api['removePhoto']>) {
    setBusy(true)
    setProblem(undefined)
    const { data, error, response } = await change({ ...ifMatch(etag), ...freshIdempotencyKey() })
    if (!isMounted()) return
    setBusy(false)
    if (data) return onSaved(data, etagOf(response))
    const refusal = error as Refusal | undefined
    if (isPreconditionFailed(response) && refusal?.current) {
      onSaved(refusal.current, etagOf(response))
      return setProblem(t('photoChangedElsewhere'))
    }
    // 413 is nginx's own, for an upload far past the API's limit.
    const code = response.status === 413 ? 'too_big' : refusal?.photo?.[0].code
    const reasons: Record<string, string | undefined> = {
      too_big: t('photoTooBig'),
      too_many_pixels: t('photoTooManyPixels'),
      not_an_image: t('photoNotAnImage'),
    }
    setProblem(reasons[String(code)] ?? t('photoError'))
  }

  async function pick() {
    // Cropped by the phone, which also makes a JPEG or PNG of whatever its camera keeps.
    const picked = await launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    })
    if (picked.canceled) return
    // Expo's own File: its fetch sends one in a form, and not React Native's { uri }.
    const file = new File(picked.assets[0].uri)
    await save((version) => getApi().setPhoto(file, version))
  }

  const source = { uri: `${apiOrigin()}${me.photo}`, headers }
  return (
    <View testID="profile-photo" style={styles.row}>
      {me.photo && headers ? (
        <Image
          testID="profile-photo-image"
          source={source}
          style={styles.image}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('photoAlt', { name: personLabel(me) })}
        />
      ) : null}
      <TextButton
        testID="profile-photo-pick"
        label={me.photo ? t('photoChange') : t('photoAdd')}
        disabled={busy}
        onPress={() => void pick()}
      />
      {me.photo ? (
        <TextButton
          testID="profile-photo-remove"
          label={t('photoRemove')}
          disabled={busy}
          onPress={() => void save((version) => getApi().removePhoto(version))}
        />
      ) : null}
      {problem && (
        <ErrorText testID="profile-photo-error" accessibilityRole="alert">
          {problem}
        </ErrorText>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  image: { width: 64, height: 64, borderRadius: radii.sm },
})
