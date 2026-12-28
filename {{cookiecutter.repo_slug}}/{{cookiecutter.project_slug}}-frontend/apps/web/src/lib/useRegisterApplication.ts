'use client'

import { useMemo } from 'react'
import type React from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { DEVICE_GRANT, type Grant } from '@/lib/applicationGrant'
import { useResumableForm } from '@/lib/pendingAct'
import { redirectUrisFrom } from '@/lib/redirectUris'
import { useValidatedFormState } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { z } from 'zod'

/** Registering an application. */
export function useRegisterApplication({
  onRegistered,
}: {
  onRegistered: (application: ApiType<'Application'>) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().trim().min(1, t('auth:validationApplicationNameRequired')),
          description: z.string().trim(),
          authorization_grant_type: z.enum(['authorization-code', DEVICE_GRANT]),
          client_type: z.enum(['confidential', 'public']),
          redirect_uris: z.string().transform(redirectUrisFrom),
          requested_scopes: z.array(z.string()),
        })
        .superRefine((application, context) => {
          if (application.authorization_grant_type !== DEVICE_GRANT && application.redirect_uris.length === 0) {
            context.addIssue({
              code: 'custom',
              path: ['redirect_uris'],
              message: t('auth:validationRedirectUrisRequired'),
            })
          }
        })
        // A device keeps no secret and is sent back nowhere, whatever the hidden fields last held.
        .transform((application) =>
          application.authorization_grant_type === DEVICE_GRANT
            ? { ...application, client_type: 'public' as const, redirect_uris: [] }
            : application
        ),
    [t]
  )
  const form = useValidatedFormState(schema, {
    name: '',
    description: '',
    authorization_grant_type: 'authorization-code' as Grant,
    client_type: 'confidential' as 'confidential' | 'public',
    redirect_uris: '',
    requested_scopes: [] as string[],
  })
  const { formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting, submit } = form
  const device = formState.authorization_grant_type === DEVICE_GRANT

  // Submitted again, as filled in, on the way back from proving who's registering it.
  const register = useResumableForm('applications:register', form, () =>
    submit(
      (application, idempotencyKey) => createApi(apiOrigin()).registerOAuthApplication(application, idempotencyKey),
      {
        failure: t('auth:registerApplicationError'),
        // Either way the form goes: to the issued secret, or to the app's own page.
        leavesOnSuccess: true,
        onSuccess: ({ data }) => onRegistered(data),
      }
    )
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    await register()
  }

  return { device, handleSubmit, formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting }
}
