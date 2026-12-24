import { useState } from 'react'

import { TOO_YOUNG_ROUTE, deviceTimeZone, noteTurnedAway, spelledOut } from './age'
import { leaveThisPhone } from './ageGate'
import { getApi } from './api'
import { useTranslation } from './i18n'
import { router } from 'expo-router'

/** Giving the birth date an account waits for: typed, shown back to be confirmed, since a slip of the finger could
 *  delete the account, and then sent. */
export function useAgeAnswer() {
  const { t, i18n } = useTranslation()
  const [birthDate, setBirthDate] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | undefined>()

  function ask() {
    setError(birthDate ? undefined : t('birthDateMissing'))
    setConfirming(Boolean(birthDate))
  }

  async function confirm() {
    setSending(true)
    const { data, response } = await getApi().answerAge({ birth_date: birthDate, time_zone: deviceTimeZone() })
    if (data?.account_kept) {
      router.replace('/(authenticated)/home')
      return
    }
    if (data) {
      await noteTurnedAway()
      await leaveThisPhone()
      router.replace(TOO_YOUNG_ROUTE)
      return
    }
    // Back to the fields, which start empty: it wasn't a date, or the server couldn't be asked.
    setBirthDate('')
    setConfirming(false)
    setSending(false)
    setError(response.status === 400 ? t('birthDateWrong') : t('ageError'))
  }

  return {
    /** Spelled out, for them to confirm. */
    typed: spelledOut(birthDate, i18n.language),
    confirming,
    sending,
    error,
    setBirthDate,
    ask,
    confirm,
    back: () => {
      setBirthDate('')
      setConfirming(false)
    },
    signOut: async () => {
      await leaveThisPhone()
      router.replace('/login')
    },
  }
}
