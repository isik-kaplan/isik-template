'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { authOrigin } from '@/lib/authOrigin'
import { useAuthAPISubmit, useAuthValidatedFormState } from '@/lib/submit'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

import { z } from 'zod'

/** Confirming an invited address by the code mailed to it, and asking for another. */
export function useAddressCode() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const schema = useMemo(() => z.object({ key: z.string().trim().min(1, t('auth:addressCodeRequired')) }), [t])
  const form = useAuthValidatedFormState(schema, { key: '' })
  const resending = useAuthAPISubmit()

  async function confirm(event: React.FormEvent) {
    event.preventDefault()
    await form.submit(({ key }) => new AuthApi(authOrigin()).verifyEmail(key), {
      failure: t('auth:addressCodeOver'),
      leavesOnSuccess: true,
      onSuccess: () => {
        router.push('/')
        router.refresh()
      },
    })
  }

  async function resend() {
    await resending.submit(() => new AuthApi(authOrigin()).resendEmailCode(), {
      success: t('auth:addressCodeResent'),
      failure: t('auth:addressCodeResendError'),
    })
  }

  return { form, confirm, resend, isResending: resending.isSubmitting }
}
