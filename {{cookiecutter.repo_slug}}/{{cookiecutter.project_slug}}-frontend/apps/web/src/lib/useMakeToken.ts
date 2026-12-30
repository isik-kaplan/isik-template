'use client'

import { useMemo, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { useTimeZone } from '@/lib/TimeZoneContext'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { endOfDay } from '@/lib/endOfDay'
import { useResumableForm } from '@/lib/pendingAct'
import { useValidatedFormState } from '@/lib/submit'

import { dayIn } from '@{{ cookiecutter.repo_slug }}/api'
import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { z } from 'zod'

const DAY = 24 * 60 * 60 * 1000

// Days from now, the end of a day they pick, or as long as they may: which the backend fills in when left out.
const EXPIRIES = ['7', '30', '90', '365', 'day', 'longest'] as const
export type Expiry = (typeof EXPIRIES)[number]

/** Those somebody whose tokens may last `longest` days has to choose from; null for no limit, undefined where it
 *  isn't known. */
export function expiriesWithin(longest: number | null | undefined): Expiry[] {
  return EXPIRIES.filter((expiry) => Number.isNaN(Number(expiry)) || !longest || Number(expiry) < longest)
}

/** When a token chosen to last `expiry` stops working, counted from `now`; none for as long as they may. */
export function expiresAt(expiry: Expiry, day: string, now: number = Date.now()): string | undefined {
  if (expiry === 'longest') return undefined
  return expiry === 'day' ? endOfDay(day)! : new Date(now + Number(expiry) * DAY).toISOString()
}

/** Making a token: what it may do and how long it lasts. */
export function useMakeToken({
  longest,
  onMade,
}: {
  longest: number | null | undefined
  onMade: (token: ApiType<'PersonalAccessToken'>) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const timeZone = useTimeZone()
  const [now] = useState(() => Date.now())
  const expiries = expiriesWithin(longest)
  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().trim().min(1, t('auth:validationTokenNameRequired')),
          scopes: z.array(z.string()),
          expiry: z.enum(EXPIRIES),
          day: z.string(),
        })
        .refine(({ expiry, day }) => expiry !== 'day' || day !== '', {
          path: ['day'],
          message: t('auth:validationTokenDayRequired'),
        })
        // An undefined expires_at is left out of the body, which is what lasting as long as it may asks for.
        .transform(({ expiry, day, ...token }) => ({ ...token, expires_at: expiresAt(expiry, day) })),
    [t]
  )
  const form = useValidatedFormState(schema, {
    name: '',
    scopes: [] as string[],
    expiry: (expiries.includes('30') ? '30' : 'longest') as Expiry,
    day: '',
  })
  const { formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting, submit } = form

  // i18next-parser only detects a literal key, so each choice is spelled out.
  const labels: Record<Expiry, string> = {
    '7': t('auth:profileTokensExpiryWeek'),
    '30': t('auth:profileTokensExpiryMonth'),
    '90': t('auth:profileTokensExpiryQuarter'),
    '365': t('auth:profileTokensExpiryYear'),
    day: t('auth:profileTokensExpiryDay'),
    longest: t('auth:profileTokensExpiryAllowed'),
  }
  if (longest === null) labels.longest = t('auth:profileTokensExpiryNever')
  else if (longest !== undefined) labels.longest = t('auth:profileTokensExpiryLongest', { count: longest })

  // Sent again, as filled in, on the way back from proving who's making it.
  const make = useResumableForm('tokens:make', form, () =>
    submit((token, idempotencyKey) => createApi(apiOrigin()).makePersonalAccessToken(token, idempotencyKey), {
      failure: t('auth:profileTokensMakeError'),
      onSuccess: ({ data }) => onMade(data),
    })
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    await make()
  }

  return {
    /** Each way for it to end there is to choose, with its words. */
    expiries: expiries.map((expiry) => ({ value: expiry, label: labels[expiry] })),
    /** The days it may end on: the last whole one before the limit, which is a choice of its own. */
    firstDay: dayIn(timeZone, new Date(now)),
    lastDay: longest ? dayIn(timeZone, new Date(now + (longest - 1) * DAY)) : undefined,
    handleSubmit,
    formState,
    formErrors,
    handleFormStateEvent,
    handleFormStateValue,
    isSubmitting,
  }
}
