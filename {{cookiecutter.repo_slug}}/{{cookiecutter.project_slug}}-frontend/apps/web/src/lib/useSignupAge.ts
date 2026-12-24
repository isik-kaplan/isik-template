'use client'

import { useRouter } from 'next/navigation'

import { useEffect, useState } from 'react'

import type { Translate } from '@/i18n/config'

import { TOO_YOUNG_PATH, birthDateRefusal, deviceTimeZone, noteTurnedAway, wasTurnedAway } from './age'
import { z } from 'zod'

/** The birth date in a signup form: whether to ask for one, what is sent of it, and where somebody too young goes. */
export function useSignupAge(minimumAge: number | null | undefined) {
  const router = useRouter()
  // Asked too once the server refuses a signup for want of one, as when its setting couldn't be read.
  const [asked, setAsked] = useState(Boolean(minimumAge))

  useEffect(() => {
    if (minimumAge && wasTurnedAway()) router.replace(TOO_YOUNG_PATH)
  }, [minimumAge, router])

  return {
    asked,
    sent: (value: { birth_date: string }) =>
      asked ? { birth_date: value.birth_date, time_zone: deviceTimeZone() } : {},
    /** For the form's `onRefusal`: true when there is nothing left to show in the form. */
    onRefusal: ({ error }: { error?: unknown }): boolean => {
      const refusal = birthDateRefusal(error)
      if (refusal === 'too_young') {
        noteTurnedAway()
        router.replace(TOO_YOUNG_PATH)
        return true
      }
      if (refusal === 'asked') setAsked(true)
      return false
    },
  }
}

export function birthDateSchema(t: Translate, asked: boolean) {
  return asked ? z.string().min(1, t('auth:validationBirthDateRequired')) : z.string()
}
