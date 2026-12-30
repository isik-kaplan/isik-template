import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { settleProving } from '@/lib/proving'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'

type Account = { email: string; hasPassword: boolean }

/** Proving who it is: which ways this account has, and each of them. */
export function useProve() {
  const { t } = useTranslation()
  const [account, setAccount] = useState<Account | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
{%- if cookiecutter.social_login != "excluded" %}
  const [code, setCode] = useState('')
{%- endif %}
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .session()
      .then(({ data }) => {
        const user = data?.data.user
        if (isMounted()) setAccount({ email: user?.email ?? '', hasPassword: user?.has_usable_password !== false })
      })
  }, [isMounted])

  async function prove() {
    setSubmitting(true)
    setError(undefined)
    const { data, error: response, response: http } = await getAuthApi().reauthenticate(password)
    setSubmitting(false)
    const throttled = tooManyRequestsMessage(t, http)
    if (throttled) {
      setError(throttled)
      return
    }
    if (data) {
      settleProving(true)
      return
    }
    setError(errorsOf(response)?.[0]?.message ?? t('proveError'))
  }

  async function sendSetPasswordLink(email: string) {
    setSubmitting(true)
    // allauth never says whether the address is registered, so there is no refusal to show.
    await getAuthApi().requestPasswordReset(email)
    setSent(true)
  }
{%- if cookiecutter.social_login != "excluded" %}

  async function sendCode(email: string) {
    setSubmitting(true)
    setError(undefined)
    const { error: response, response: http } = await getAuthApi().requestReauthenticationCode({ email })
    setSubmitting(false)
    if (response) {
      setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('proveCodeSendError'))
      return
    }
    setSent(true)
  }

  async function proveWithCode() {
    setSubmitting(true)
    setError(undefined)
    const { data, error: response, response: http } = await getAuthApi().confirmReauthenticationCode(code.trim())
    setSubmitting(false)
    if (data) {
      settleProving(true)
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('proveCodeError'))
  }
{%- endif %}

  return {
    account,
    password,
    setPassword,
    error,
    submitting,
    sent,
    prove,
    sendSetPasswordLink,
{%- if cookiecutter.social_login != "excluded" %}
    code,
    setCode,
    sendCode,
    proveWithCode,
{%- endif %}
  }
}
