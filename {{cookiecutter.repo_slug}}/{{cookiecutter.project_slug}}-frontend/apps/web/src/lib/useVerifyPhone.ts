'use client'

import { useRouter } from 'next/navigation'

import { useMemo, useState } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { E164 } from '@/lib/phone'
import { useAuthAPISubmit, useAuthValidatedFormState } from '@/lib/submit'

import { AuthApi, hasPendingVerifyEmail, pendingMfaTypes } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { z } from 'zod'

/** Confirming a number by the code texted to it, asking for another code, and correcting the number. */
export function useVerifyPhone({ redirectTo }: { redirectTo: string }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const [changing, setChanging] = useState(false)
  const codeSchema = useMemo(() => z.object({ code: z.string().trim().min(1, t('auth:verifyPhoneError')) }), [t])
  const code = useAuthValidatedFormState(codeSchema, { code: '' })
  const numberSchema = useMemo(() => z.object({ phone: z.string().regex(E164, t('auth:validationPhoneInvalid')) }), [t])
  const number = useAuthValidatedFormState(numberSchema, { phone: '' })
  const resending = useAuthAPISubmit()

  async function verify(event: React.FormEvent) {
    event.preventDefault()
    await code.submit((value) => new AuthApi(authOrigin()).verifyPhone(value.code), {
      // The login goes on to whatever it still owes: the address after a signup, a second factor after a login.
      isSuccess: ({ data, error }) => Boolean(data) || hasPendingVerifyEmail(error) || pendingMfaTypes(error) !== null,
      failure: t('auth:verifyPhoneError'),
      leavesOnSuccess: true,
      onSuccess: ({ error }) => {
        if (hasPendingVerifyEmail(error)) {
          router.push('/auth/signup-email-sent')
          return
        }
        if (pendingMfaTypes(error) !== null) {
          router.push(`/auth/two-factor?next=${encodeURIComponent(redirectTo)}`)
          return
        }
        router.push(redirectTo)
        router.refresh()
      },
    })
  }

  async function resend() {
    await resending.submit(() => new AuthApi(authOrigin()).resendPhoneCode(), {
      success: t('auth:verifyPhoneResent'),
      failure: t('auth:verifyPhoneResendError'),
    })
  }

  async function change(event: React.FormEvent) {
    event.preventDefault()
    await number.submit((value) => new AuthApi(authOrigin()).changePhone(value.phone), {
      success: t('auth:verifyPhoneChanged'),
      failure: t('auth:verifyPhoneChangeError'),
      onSuccess: () => {
        setChanging(false)
        number.resetFormState()
      },
    })
  }

  return { code, number, resending, verify, resend, change, changing, setChanging }
}
