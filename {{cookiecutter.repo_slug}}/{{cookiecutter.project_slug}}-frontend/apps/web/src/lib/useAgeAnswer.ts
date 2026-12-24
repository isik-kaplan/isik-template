'use client'

import { useState } from 'react'

import { useClientTranslation } from '@/i18n/client'

import { TOO_YOUNG_PATH, deviceTimeZone, noteTurnedAway } from './age'
import { createApi } from './apiClients'
import { apiOrigin } from './apiOrigin'
import { broadcastSessionCleared } from './sessionChannel'
import { useAPISubmit } from './submit'

/** Giving the birth date an account waits for: typed, shown back to be confirmed, since a slip of the finger could
 *  delete the account, and then sent. */
export function useAgeAnswer() {
  const { t } = useClientTranslation(['auth'])
  const { isSubmitting, submit } = useAPISubmit()
  const [birthDate, setBirthDate] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string>()

  function change(value: string) {
    setBirthDate(value)
    setError(undefined)
  }

  function ask() {
    if (birthDate) setConfirming(true)
    else setError(t('auth:validationBirthDateRequired'))
  }

  async function confirm() {
    const answer = { birth_date: birthDate, time_zone: deviceTimeZone() }
    await submit(() => createApi(apiOrigin()).answerAge(answer), {
      failure: t('auth:ageError'),
      leavesOnSuccess: true,
      setFormErrors: (errors) => {
        back()
        setError(errors.birth_date?.[0] ?? t('auth:ageError'))
      },
      onSuccess: ({ data }) => {
        if (data.account_kept) {
          // A whole load: every page was read while the account was held.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign('/')
          return
        }
        noteTurnedAway()
        broadcastSessionCleared()
        window.location.assign(TOO_YOUNG_PATH)
      },
    })
  }

  function back() {
    // The fields come back empty, so what they held is no longer an answer.
    setBirthDate('')
    setConfirming(false)
  }

  return { birthDate, confirming, error, isSubmitting, change, ask, confirm, back }
}
