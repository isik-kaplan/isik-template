'use client'

import { useMemo, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { E164 } from '@/lib/phone'
import { useAuthValidatedFormState } from '@/lib/submit'

import { z } from 'zod'

export type PhoneNumber = { phone: string; verified: boolean }

/** The account's number, and changing it once the new one's code comes back. */
export function usePhoneNumber({ initialPhone }: { initialPhone: PhoneNumber | null }) {
  const { t } = useClientTranslation(['auth'])
  const [phone, setPhone] = useState(initialPhone)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const numberSchema = useMemo(() => z.object({ phone: z.string().regex(E164, t('auth:validationPhoneInvalid')) }), [t])
  const number = useAuthValidatedFormState(numberSchema, { phone: '' })
  const codeSchema = useMemo(() => z.object({ code: z.string().trim().min(1, t('auth:verifyPhoneError')) }), [t])
  const code = useAuthValidatedFormState(codeSchema, { code: '' })

  async function change(event: React.FormEvent) {
    event.preventDefault()
    await number.submit((value) => createAuthApi(authOrigin()).changePhone(value.phone), {
      failure: t('auth:profilePhoneChangeError'),
      onSuccess: ({ data }) => {
        setSentTo(data.data[0].phone)
        number.resetFormState()
      },
    })
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault()
    await code.submit((value) => createAuthApi(authOrigin()).verifyPhone(value.code), {
      success: t('auth:profilePhoneChanged'),
      failure: t('auth:verifyPhoneError'),
      onSuccess: () => {
        setPhone({ phone: sentTo as string, verified: true })
        setSentTo(null)
        code.resetFormState()
      },
    })
  }

  return { number, code, change, verify, phone, sentTo }
}
