{% if cookiecutter.social_login == "excluded" -%}
import { useTranslation } from '@/lib/i18n'
import { settleProving } from '@/lib/proving'
import { useProve } from '@/lib/useProve'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Heading } from './Heading'
import { ProveWithSecondFactor } from './ProveWithSecondFactor'
import { Screen } from './Screen'
import { Text } from './Text'
import { TextButton } from './TextButton'
import { TextField } from './TextField'

/** A passwordless account is offered setting one by email. */
export function Prove() {
  const { t } = useTranslation()
  const { account, password, setPassword, error, submitting, sent, prove, sendSetPasswordLink } = useProve()

  const cancel = <TextButton testID="prove-cancel" label={t('proveCancel')} onPress={() => settleProving(false)} />

  if (!account) return <Screen testID="prove-loading">{cancel}</Screen>

  if (!account.hasPassword) {
    return (
      <Screen testID="prove-set-password">
        <Heading testID="prove-heading">{t('proveHeading')}</Heading>
        {sent ? (
          <Text testID="prove-set-password-sent">{t('proveSetPasswordSent', { email: account.email })}</Text>
        ) : (
          <>
            <Text testID="prove-set-password-hint">{t('proveSetPasswordHint')}</Text>
            <Button
              testID="prove-set-password-submit"
              labelTestID="prove-set-password-submit-label"
              disabled={submitting}
              onPress={() => sendSetPasswordLink(account.email)}
              label={t('proveSetPasswordAction')}
            />
          </>
        )}
        <ProveWithSecondFactor />
        {cancel}
      </Screen>
    )
  }

  return (
    <Screen testID="prove-form">
      <Heading testID="prove-heading">{t('proveHeading')}</Heading>
      <TextField
        testID="prove-password-input"
        placeholder={t('provePasswordPlaceholder')}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {error && <ErrorText testID="prove-error">{error}</ErrorText>}
      <Button
        testID="prove-submit"
        labelTestID="prove-submit-label"
        disabled={submitting}
        onPress={prove}
        label={submitting ? t('proveSubmitting') : t('proveSubmit')}
      />
      <ProveWithSecondFactor />
      {cancel}
    </Screen>
  )
}
{%- else -%}
import { useTranslation } from '@/lib/i18n'
import { settleProving } from '@/lib/proving'
import { passwordsSignIn } from '@/lib/socialProviders'
import { useProve } from '@/lib/useProve'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Heading } from './Heading'
import { ProveWithApple } from './ProveWithApple'
import { ProveWithSecondFactor } from './ProveWithSecondFactor'
import { Screen } from './Screen'
import { Text } from './Text'
import { TextButton } from './TextButton'
import { TextField } from './TextField'

/** A passwordless account is offered setting one by email. With SOCIAL_LOGIN__ONLY nobody has a password, and a
 * code by email proves it instead. Apple's own sheet proves it too, where Apple is linked. */
export function Prove() {
  const { t } = useTranslation()
  const {
    account,
    password,
    setPassword,
    error,
    submitting,
    sent,
    prove,
    sendSetPasswordLink,
    code,
    setCode,
    sendCode,
    proveWithCode,
  } = useProve()

  const cancel = <TextButton testID="prove-cancel" label={t('proveCancel')} onPress={() => settleProving(false)} />

  if (!account) return <Screen testID="prove-loading">{cancel}</Screen>

  if (!passwordsSignIn()) {
    return (
      <Screen testID="prove-code">
        <Heading testID="prove-heading">{t('proveHeading')}</Heading>
        {sent ? (
          <>
            <Text testID="prove-code-sent">{t('proveCodeSent', { email: account.email })}</Text>
            <TextField
              testID="prove-code-input"
              placeholder={t('proveCodePlaceholder')}
              autoCapitalize="characters"
              autoComplete="one-time-code"
              value={code}
              onChangeText={setCode}
            />
            <Button
              testID="prove-code-submit"
              labelTestID="prove-code-submit-label"
              disabled={submitting}
              onPress={proveWithCode}
              label={t('proveSubmit')}
            />
          </>
        ) : (
          <Button
            testID="prove-code-send"
            labelTestID="prove-code-send-label"
            disabled={submitting}
            onPress={() => sendCode(account.email)}
            label={t('proveCodeSend', { email: account.email })}
          />
        )}
        {error && <ErrorText testID="prove-error">{error}</ErrorText>}
        <ProveWithApple />
        <ProveWithSecondFactor />
        {cancel}
      </Screen>
    )
  }

  if (!account.hasPassword) {
    return (
      <Screen testID="prove-set-password">
        <Heading testID="prove-heading">{t('proveHeading')}</Heading>
        {sent ? (
          <Text testID="prove-set-password-sent">{t('proveSetPasswordSent', { email: account.email })}</Text>
        ) : (
          <>
            <Text testID="prove-set-password-hint">{t('proveSetPasswordHint')}</Text>
            <Button
              testID="prove-set-password-submit"
              labelTestID="prove-set-password-submit-label"
              disabled={submitting}
              onPress={() => sendSetPasswordLink(account.email)}
              label={t('proveSetPasswordAction')}
            />
          </>
        )}
        <ProveWithApple />
        <ProveWithSecondFactor />
        {cancel}
      </Screen>
    )
  }

  return (
    <Screen testID="prove-form">
      <Heading testID="prove-heading">{t('proveHeading')}</Heading>
      <TextField
        testID="prove-password-input"
        placeholder={t('provePasswordPlaceholder')}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {error && <ErrorText testID="prove-error">{error}</ErrorText>}
      <Button
        testID="prove-submit"
        labelTestID="prove-submit-label"
        disabled={submitting}
        onPress={prove}
        label={submitting ? t('proveSubmitting') : t('proveSubmit')}
      />
      <ProveWithApple />
      <ProveWithSecondFactor />
      {cancel}
    </Screen>
  )
}
{%- endif %}
