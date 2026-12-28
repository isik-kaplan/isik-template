{% if cookiecutter.social_login == "excluded" -%}
import { Button, ErrorText, Heading, ProveWithSecondFactor, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useProve } from '@/lib/useProve'

/** A passwordless account is offered setting one by email. */
export default function Prove() {
  const { t } = useTranslation()
  const { account, password, setPassword, error, submitting, sent, prove, sendSetPasswordLink } = useProve()

  if (!account) return <Screen testID="prove-loading">{null}</Screen>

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
    </Screen>
  )
}
{%- else -%}
import {
  Button,
  ErrorText,
  Heading,
  ProveWithApple,
  ProveWithSecondFactor,
  Screen,
  Text,
  TextField,
} from '@/components'

import { useTranslation } from '@/lib/i18n'
import { passwordsSignIn } from '@/lib/socialProviders'
import { useProve } from '@/lib/useProve'

/** A passwordless account is offered setting one by email. With SOCIAL_LOGIN__ONLY nobody has a password, and a
 * code by email proves it instead. Apple's own sheet proves it too, where Apple is linked. */
export default function Prove() {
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

  if (!account) return <Screen testID="prove-loading">{null}</Screen>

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
    </Screen>
  )
}
{%- endif %}
