import { useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'

type PhoneNumber = { phone: string; verified: boolean }

/** The account's number, and changing it once the new one's code comes back. */
export function usePhoneNumber() {
  const { t } = useTranslation()
  const [phone, setPhone] = useState<PhoneNumber | null>(null)
  const [number, setNumber] = useState('')
  // The new number, until the code texted to it comes back.
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .phone()
      .then(({ data }) => {
        if (!isMounted() || !data) return
        setPhone(data.data.find(({ pending }) => !pending) ?? null)
        setSentTo(data.data.find(({ pending }) => pending)?.phone ?? null)
      })
  }, [isMounted])

  async function send() {
    setError(undefined)
    setNotice(undefined)
    const { data, error: response, response: http } = await getAuthApi().changePhone(number)
    if (data) {
      setSentTo(data.data[0].phone)
      setNumber('')
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('profilePhoneChangeError'))
  }

  async function resend() {
    setError(undefined)
    setNotice(undefined)
    const { response } = await getAuthApi().resendPhoneCode()
    if (response.ok) setNotice(t('verifyPhoneResent'))
    else setError(tooManyRequestsMessage(t, response) ?? t('verifyPhoneResendError'))
  }

  /** Forgets the new number, so another can be given. */
  async function forget() {
    setError(undefined)
    setNotice(undefined)
    const { data, response } = await getAuthApi().forgetNewPhone()
    if (!data) {
      setError(tooManyRequestsMessage(t, response) ?? t('profilePhoneForgetError'))
      return
    }
    setSentTo(null)
    setCode('')
  }

  async function verify() {
    setError(undefined)
    setNotice(undefined)
    const { data, error: response, response: http } = await getAuthApi().verifyPhone(code.trim())
    if (data) {
      setPhone({ phone: sentTo as string, verified: true })
      setSentTo(null)
      setCode('')
      setNotice(t('profilePhoneSaved'))
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('verifyPhoneError'))
  }

  return { send, verify, resend, forget, phone, number, setNumber, sentTo, code, setCode, error, notice }
}
