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
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [saved, setSaved] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    getAuthApi()
      .phone()
      .then(({ data }) => {
        if (isMounted()) setPhone(data?.data[0] ?? null)
      })
  }, [isMounted])

  async function send() {
    setError(undefined)
    setSaved(false)
    const { data, error: response, response: http } = await getAuthApi().changePhone(number)
    if (data) {
      setSentTo(data.data[0].phone)
      setNumber('')
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('profilePhoneChangeError'))
  }

  async function verify() {
    setError(undefined)
    const { data, error: response, response: http } = await getAuthApi().verifyPhone(code.trim())
    if (data) {
      setPhone({ phone: sentTo as string, verified: true })
      setSentTo(null)
      setCode('')
      setSaved(true)
      return
    }
    setError(tooManyRequestsMessage(t, http) ?? errorsOf(response)?.[0]?.message ?? t('verifyPhoneError'))
  }

  return { send, verify, phone, number, setNumber, sentTo, code, setCode, error, saved }
}
