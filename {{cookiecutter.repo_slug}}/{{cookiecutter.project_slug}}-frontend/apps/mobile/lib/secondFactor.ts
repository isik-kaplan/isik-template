import { useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { getAuthApi } from '@/lib/session'

import { useIsMounted } from '@isikk/core/hooks'

/** The `second_factor` part of users/me. `required_from` is only set while that date is still ahead. */
export type SecondFactor = {
  required: boolean
  required_from: string | null
  reason: 'policy' | 'setting' | null
  has: boolean
}

/** Required now and not set up: the backend refuses everything else until they enroll. */
export function mustEnroll(secondFactor: SecondFactor | undefined): boolean {
  return Boolean(secondFactor?.required && !secondFactor.has && !secondFactor.required_from)
}

/** The date two-factor becomes required for someone without it, while that date is still ahead. */
export function requiredFrom(secondFactor: SecondFactor | undefined): string | null {
  return secondFactor?.required && !secondFactor.has ? secondFactor.required_from : null
}

/** A "YYYY-MM-DD" day in the reader's language. Read as UTC, so a phone west of Greenwich shows the same day. */
export function formatDay(day: string, language: string): string {
  return new Date(day).toLocaleDateString(language, { dateStyle: 'long', timeZone: 'UTC' })
}

/** Undefined until users/me answers, and after a failed answer. */
export function useSecondFactor(): SecondFactor | undefined {
  const [secondFactor, setSecondFactor] = useState<SecondFactor | undefined>()
  const isMounted = useIsMounted()

  useEffect(() => {
    // A locked keychain or no network leaves it unknown: nothing is asked of them until users/me answers.
    getApi()
      .me()
      .then(({ data }) => {
        if (isMounted()) setSecondFactor(data?.second_factor)
      })
      .catch(() => undefined)
  }, [isMounted])

  return secondFactor
}

/** allauth's own answer: with MFA__ENABLED off it lists no supported types, and the app offers no setup. */
export function useTotpSupported(): boolean {
  const [supported, setSupported] = useState(false)
  const isMounted = useIsMounted()

  useEffect(() => {
    // Unknown, it offers no setup rather than one that can't be finished.
    getAuthApi()
      .config()
      .then(({ data }) => {
        if (isMounted()) setSupported(data?.data.mfa?.supported_types.includes('totp') ?? false)
      })
      .catch(() => undefined)
  }, [isMounted])

  return supported
}
