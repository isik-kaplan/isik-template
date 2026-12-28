{% if cookiecutter.social_login == "excluded" -%}
import { Button, ErrorText, Heading, PasskeySignIn, Screen, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { useLogin } from '@/lib/useLogin'

import { Link } from 'expo-router'

export default function Login() {
  const { t } = useTranslation()
  const {
    signupOpen,
    login,
    setLogin,
    password,
    setPassword,
    error,
    setError,
    submitting,
    placeholder,
    keyboardType,
    submit,
  } = useLogin()

  return (
    <Screen testID="login-form">
      <Heading testID="login-heading">{t('loginHeading')}</Heading>
      <>
        <TextField
          testID="email-input"
          placeholder={placeholder}
          autoCapitalize="none"
          keyboardType={keyboardType}
          value={login}
          onChangeText={setLogin}
        />
        <TextField
          testID="password-input"
          placeholder={t('passwordPlaceholder')}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
      </>
      {error && <ErrorText testID="login-error">{error}</ErrorText>}
      <Button
        testID="login-submit"
        labelTestID="login-submit-label"
        disabled={submitting}
        onPress={submit}
        label={submitting ? t('loginSubmitting') : t('loginSubmit')}
      />
      <PasskeySignIn onError={setError} />
      {signupOpen && (
        <Link href="/signup" testID="signup-link">
          <Text>{t('loginSignupLink')}</Text>
        </Link>
      )}
      <Link href="/forgot-password" testID="forgot-password-link">
        <Text>{t('loginForgotPasswordLink')}</Text>
      </Link>
    </Screen>
  )
}
{%- else -%}
import { Button, ErrorText, Heading, PasskeySignIn, Screen, SocialLoginButtons, Text, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { passwordsSignIn } from '@/lib/socialProviders'
import { useLogin } from '@/lib/useLogin'

import { Link } from 'expo-router'

export default function Login() {
  const { t } = useTranslation()
  const {
    signupOpen,
    login,
    setLogin,
    password,
    setPassword,
    error,
    setError,
    submitting,
    placeholder,
    keyboardType,
    submit,
  } = useLogin()

  return (
    <Screen testID="login-form">
      <Heading testID="login-heading">{t('loginHeading')}</Heading>
      {passwordsSignIn() && (
        <>
          <TextField
            testID="email-input"
            placeholder={placeholder}
            autoCapitalize="none"
            keyboardType={keyboardType}
            value={login}
            onChangeText={setLogin}
          />
          <TextField
            testID="password-input"
            placeholder={t('passwordPlaceholder')}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        </>
      )}
      {error && <ErrorText testID="login-error">{error}</ErrorText>}
      {passwordsSignIn() && (
        <Button
          testID="login-submit"
          labelTestID="login-submit-label"
          disabled={submitting}
          onPress={submit}
          label={submitting ? t('loginSubmitting') : t('loginSubmit')}
        />
      )}
      <PasskeySignIn onError={setError} />
      <SocialLoginButtons onError={setError} />
      {signupOpen && (
        <Link href="/signup" testID="signup-link">
          <Text>{t('loginSignupLink')}</Text>
        </Link>
      )}
      {passwordsSignIn() && (
        <Link href="/forgot-password" testID="forgot-password-link">
          <Text>{t('loginForgotPasswordLink')}</Text>
        </Link>
      )}
    </Screen>
  )
}
{%- endif %}
