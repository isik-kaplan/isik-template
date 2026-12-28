import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { personLabel } from '@/lib/names'
import { type ProfilePhotoProps, useProfilePhoto } from '@/lib/useProfilePhoto'
import { radii, spacing } from '@/theme'

import { ErrorText } from './ErrorText'
import { TextButton } from './TextButton'
import { Image, StyleSheet, View } from 'react-native'

/** The signed-in person's photo, and changing it. Saved on its own, at once, under the version the names are saved
 *  under too, so `onSaved` hands on the account and its new version. */
export function ProfilePhoto({ me, etag, onSaved }: ProfilePhotoProps) {
  const { t } = useTranslation()
  const { source, save, pick, headers, busy, problem } = useProfilePhoto({ me, etag, onSaved })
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
      {problem && <ErrorText testID="profile-photo-error">{problem}</ErrorText>}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  image: { width: 64, height: 64, borderRadius: radii.sm },
})
