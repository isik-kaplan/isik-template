'use client'

import { useMemo, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableForm } from '@/lib/pendingAct'
import { E164 } from '@/lib/phone'
import { useAuthAPISubmit, useAuthValidatedFormState } from '@/lib/submit'

import { z } from 'zod'

export type PhoneNumber = { phone: string; verified: boolean }

/** The account's number, and the new one that takes its place once its code comes back. */
export function usePhoneNumber({
  initialPhone,
  initialPending,
}: {
  initialPhone: PhoneNumber | null
  /** The new number a code was texted to before, if one still waits for it. */
  initialPending: string | null
}) {
  const { t } = useClientTranslation(['auth'])
  const [phone, setPhone] = useState(initialPhone)
  const [pending, setPending] = useState(initialPending)
  const row = useAuthAPISubmit()
  const numberSchema = useMemo(() => z.object({ phone: z.string().regex(E164, t('auth:validationPhoneInvalid')) }), [t])
  const number = useAuthValidatedFormState(numberSchema, { phone: '' })
  const codeSchema = useMemo(() => z.object({ code: z.string().trim().min(1, t('auth:verifyPhoneError')) }), [t])
  const code = useAuthValidatedFormState(codeSchema, { code: '' })

  // Sent again, with the number typed, on the way back from proving whose account it is.
  const send = useResumableForm('phone:change', number, () =>
    number.submit((value) => createAuthApi(authOrigin()).changePhone(value.phone), {
      failure: t('auth:profilePhoneChangeError'),
      onSuccess: ({ data }) => {
        setPending(data.data[0].phone)
        number.resetFormState()
        code.resetFormState()
      },
    })
  )

  async function change(event: React.FormEvent) {
    event.preventDefault()
    await send()
  }

  async function resend() {
    await row.submit(() => createAuthApi(authOrigin()).resendPhoneCode(), {
      success: t('auth:verifyPhoneResent'),
      failure: t('auth:verifyPhoneResendError'),
    })
  }

  async function forget() {
    await row.submit(() => createAuthApi(authOrigin()).forgetNewPhone(), {
      failure: t('auth:profilePhoneForgetError'),
      onSuccess: () => {
        setPending(null)
        code.resetFormState()
      },
    })
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault()
    await code.submit((value) => createAuthApi(authOrigin()).verifyPhone(value.code), {
      success: t('auth:profilePhoneChanged'),
      failure: t('auth:verifyPhoneError'),
      onSuccess: () => {
        setPhone({ phone: pending as string, verified: true })
        setPending(null)
        code.resetFormState()
      },
    })
  }

  return { number, code, change, verify, resend, forget, phone, pending, isRowBusy: row.isSubmitting }
}
