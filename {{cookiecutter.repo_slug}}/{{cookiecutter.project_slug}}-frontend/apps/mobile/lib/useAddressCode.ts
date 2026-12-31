import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { type AwaitedCode, errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

/** Whether this sign-in went to the code screen: an invitation named its address, so a code confirms it, not a link. */
export async function wentToAddressCode(): Promise<boolean> {
  const { data } = await getAuthApi().awaitedEmailCode()
  if (data) router.replace('/address-code')
  return Boolean(data)
}

/** Confirming an invited address by the code mailed to it, and asking for another. */
export function useAddressCode() {
  const { t } = useTranslation()
  const [awaited, setAwaited] = useState<AwaitedCode | undefined>()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .awaitedEmailCode()
      .then(({ data }) => {
        if (!isMounted()) return
        if (data) setAwaited(data.data)
        else router.replace('/login')
      })
  }, [isMounted])

  async function confirm() {
    setSubmitting(true)
    setError(undefined)
    setNotice(undefined)
    const { data, error: refusal, response } = await getAuthApi().verifyEmail(code.trim())
    setSubmitting(false)
    if (data?.meta.is_authenticated) router.replace('/(authenticated)/home')
    else setError(tooManyRequestsMessage(t, response) ?? errorsOf(refusal)?.[0]?.message ?? t('addressCodeOver'))
  }

  async function resend() {
    setError(undefined)
    setNotice(undefined)
    const { response } = await getAuthApi().resendEmailCode()
    if (response.ok) setNotice(t('addressCodeResent'))
    else setError(tooManyRequestsMessage(t, response) ?? t('addressCodeResendError'))
  }

  return { awaited, code, setCode, error, notice, submitting, confirm, resend }
}
