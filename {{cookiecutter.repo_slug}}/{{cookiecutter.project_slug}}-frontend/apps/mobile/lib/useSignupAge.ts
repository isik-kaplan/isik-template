import { useEffect, useState } from 'react'

import { TOO_YOUNG_ROUTE, birthDateRefusal, deviceTimeZone, noteTurnedAway, wasTurnedAway } from './age'
import { led } from './ageGate'
import { authConfig } from './authConfig'
import { getAuthApi } from './session'
import { storeSays } from './storeAge'
import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'

type Rules = { minimum_age: number; store_age_check: boolean; store_age_regions: string[] }

/** The birth date in a signup screen, and what the phone's store says before anything is sent. */
export function useSignupAge() {
  const [rules, setRules] = useState<Rules | undefined>()
  // Asked too once the server refuses a signup for want of one, as when its setting couldn't be read.
  const [needed, setNeeded] = useState(false)
  const [birthDate, setBirthDate] = useState('')
  const isMounted = useIsMounted()

  useEffect(() => {
    authConfig().then(async ({ data }) => {
      const account = data?.data.account
      if (!account?.minimum_age || !isMounted()) return
      setRules(account)
      if (await wasTurnedAway()) router.replace(TOO_YOUNG_ROUTE)
    })
  }, [isMounted])

  const asked = needed || rules !== undefined

  return {
    asked,
    setBirthDate,
    /** Asked and not given yet. */
    missing: asked && !birthDate,
    sent: asked ? { birth_date: birthDate, time_zone: deviceTimeZone() } : {},
    /** Whether the store's word leads somewhere else, before anything typed leaves this phone. */
    async stopped(): Promise<boolean> {
      if (!rules?.store_age_check) return false
      const answer = await storeSays(rules.minimum_age, rules.store_age_regions)
      if (answer === 'too_young') {
        await noteTurnedAway()
        // What a provider said of them waits in a session on the server.
        await getAuthApi().logout()
      }
      return led(answer, false)
    },
    /** Whether the server refused them as too young; another refusal of the birth date shows the fields. */
    async turnedAway(error: unknown): Promise<boolean> {
      const refusal = birthDateRefusal(error)
      if (refusal === 'asked') setNeeded(true)
      if (refusal !== 'too_young') return false
      await noteTurnedAway()
      router.replace(TOO_YOUNG_ROUTE)
      return true
    },
  }
}
