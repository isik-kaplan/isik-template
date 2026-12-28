'use client'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableForm } from '@/lib/pendingAct'
import { useValidatedFormState } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { z } from 'zod'

const DAY = 24 * 60 * 60 * 1000

// Days from now, or never: as long as their longest lifetime allows, which the backend fills in when left out.
export const EXPIRIES = ['7', '30', '90', '365', 'lifetime'] as const
type Expiry = (typeof EXPIRIES)[number]

/** When a token chosen to last `expiry` stops working, counted from `now`; none for the lifetime. */
export function expiresAt(expiry: Expiry, now: number = Date.now()): string | undefined {
  return expiry === 'lifetime' ? undefined : new Date(now + Number(expiry) * DAY).toISOString()
}

/** Making a token: what it may do and how long it lasts. */
export function useMakeToken({ onMade }: { onMade: (token: ApiType<'PersonalAccessToken'>) => void }) {
  const { t } = useClientTranslation(['auth'])
  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().trim().min(1, t('auth:validationTokenNameRequired')),
          scopes: z.array(z.string()),
          expiry: z.enum(EXPIRIES),
        })
        // An undefined expires_at is left out of the body, which is what lasting the lifetime asks for.
        .transform(({ expiry, ...token }) => ({ ...token, expires_at: expiresAt(expiry) })),
    [t]
  )
  const form = useValidatedFormState(schema, { name: '', scopes: [] as string[], expiry: '30' as Expiry })
  const { formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting, submit } = form

  // i18next-parser only detects a literal key, so each choice is spelled out.
  const labels: Record<Expiry, string> = {
    '7': t('auth:profileTokensExpiryWeek'),
    '30': t('auth:profileTokensExpiryMonth'),
    '90': t('auth:profileTokensExpiryQuarter'),
    '365': t('auth:profileTokensExpiryYear'),
    lifetime: t('auth:profileTokensExpiryLifetime'),
  }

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

  return { labels, handleSubmit, formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting }
}
