'use client'

import { type ReactNode, createContext, useContext, useEffect, useSyncExternalStore } from 'react'

import { deviceTimeZone } from '@/lib/age'
import { mayKeep } from '@/lib/storageChoices'
import { TIME_ZONE_COOKIE_NAME } from '@/lib/timeZoneCookie'

const YEAR = 60 * 60 * 24 * 365
const TimeZoneContext = createContext('UTC')

/** Tells the server which time zone this browser is in, for its next page; `last` is what it was told before. */
export function TimeZoneProvider({ last, children }: { last: string; children: ReactNode }) {
  useEffect(() => {
    if (!mayKeep(TIME_ZONE_COOKIE_NAME)) return
    document.cookie = `${TIME_ZONE_COOKIE_NAME}=${encodeURIComponent(deviceTimeZone())}; path=/; max-age=${YEAR}`
  }, [])
  return <TimeZoneContext.Provider value={last}>{children}</TimeZoneContext.Provider>
}

const never = () => () => {}

/** This browser's time zone, once it is known: hydrating has to match what the server wrote. */
export function useTimeZone(): string {
  const last = useContext(TimeZoneContext)
  return useSyncExternalStore(never, deviceTimeZone, () => last)
}
