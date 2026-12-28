import { useTranslation } from '@/lib/i18n'
import { useProveWithSecondFactor } from '@/lib/useProveWithSecondFactor'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Text } from './Text'
import { TextField } from './TextField'

/** For someone with a second factor: its code, a recovery code, or a passkey on this phone proves it is them too. */
export function ProveWithSecondFactor() {
  const { t } = useTranslation()
  const { prove, proveWithPasskey, codes, passkey, code, setCode, error, submitting } = useProveWithSecondFactor()
  if (!codes && !passkey) return null
  return (
    <>
      {passkey && (
        <Button testID="prove-passkey" label={t('provePasskey')} disabled={submitting} onPress={proveWithPasskey} />
      )}
      {codes && (
        <>
          <Text testID="prove-second-factor-hint">{t('proveSecondFactorHint')}</Text>
          <TextField
            testID="prove-second-factor-input"
            placeholder={t('proveSecondFactorPlaceholder')}
            autoComplete="one-time-code"
            autoCapitalize="none"
            value={code}
            onChangeText={setCode}
          />
          <Button
            testID="prove-second-factor-submit"
            label={t('proveSubmit')}
            disabled={submitting || code.trim().length === 0}
            onPress={prove}
          />
        </>
      )}
      {error && <ErrorText testID="prove-second-factor-error">{error}</ErrorText>}
    </>
  )
}
