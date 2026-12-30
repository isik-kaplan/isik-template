import { Button, ErrorText, Heading, ListRow, Screen, Text, TextButton } from '@/components'

import { askFirst } from '@/lib/askFirst'
import { useTranslation } from '@/lib/i18n'
import { usePasskeys } from '@/lib/usePasskeys'

import { toDate } from '@isikk/core'

export default function ProfilePasskeys() {
  const { t } = useTranslation()
  const { add, remove, passkeys, busy, error, codes } = usePasskeys()
  return (
    <Screen testID="profile-passkeys" back>
      <Heading testID="profile-passkeys-heading">{t('profilePasskeysHeading')}</Heading>
      <Text testID="profile-passkeys-hint" muted>
        {t('profilePasskeysHint')}
      </Text>
      {passkeys?.length === 0 && <Text testID="profile-passkeys-none">{t('profilePasskeysNone')}</Text>}
      {passkeys?.map((passkey) => (
        <ListRow key={passkey.id} testID={`passkey-${passkey.id}`}>
          <Text testID={`passkey-${passkey.id}-name`}>{passkey.name}</Text>
          <Text testID={`passkey-${passkey.id}-added`} muted>
            {t('profilePasskeysAddedOn', { date: toDate(passkey.createdAt, 'seconds').toLocaleDateString() })}
          </Text>
          <TextButton
            testID={`passkey-${passkey.id}-remove`}
            label={t('profilePasskeysRemove')}
            disabled={busy}
            onPress={() =>
              askFirst(t, {
                title: t('profilePasskeysRemoveTitle', { name: passkey.name }),
                hint: t('profilePasskeysRemoveHint'),
                yes: t('profilePasskeysRemove'),
                act: () => remove(passkey.id),
              })
            }
          />
        </ListRow>
      ))}
      {codes && (
        <>
          <Text testID="profile-passkeys-codes-label">{t('profileTwoFactorCodesLabel')}</Text>
          <Text testID="profile-passkeys-codes" selectable>
            {codes.join('\n')}
          </Text>
        </>
      )}
      {error && <ErrorText testID="profile-passkeys-error">{error}</ErrorText>}
      <Button testID="profile-passkeys-add" label={t('profilePasskeysAdd')} disabled={busy} onPress={add} />
    </Screen>
  )
}
