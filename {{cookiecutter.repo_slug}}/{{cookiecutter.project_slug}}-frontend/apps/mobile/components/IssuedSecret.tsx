import { useTranslation } from '@/lib/i18n'

import { OneTimeSecret } from './OneTimeSecret'
import { Text } from './Text'

/** A client secret, in the one answer that carries it: it is stored hashed, so this is the only copy. */
export function IssuedSecret({ clientId, secret }: { clientId: string; secret: string }) {
  const { t } = useTranslation()
  return (
    <>
      <Text testID="issued-secret-title">{t('applicationSecretIssuedTitle')}</Text>
      <Text muted>{t('applicationSecretIssuedHint')}</Text>
      <Text muted>{t('applicationClientId')}</Text>
      <Text testID="issued-secret-client-id" selectable>
        {clientId}
      </Text>
      <Text muted>{t('applicationSecretLabel')}</Text>
      <OneTimeSecret testID="issued-secret-value" value={secret} />
    </>
  )
}
