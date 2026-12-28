'use client'

import { useRouter } from 'next/navigation'

import { useMemo } from 'react'
import type React from 'react'

import { i18next, useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { DEVICE_GRANT } from '@/lib/applicationGrant'
import { useResumableForm } from '@/lib/pendingAct'
import { redirectUrisFrom } from '@/lib/redirectUris'
import { useVersionedFormState } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { toast } from 'sonner'
import { z } from 'zod'

/** An application as this form holds it: its redirect URIs one to a line. */
function asForm(application: ApiType<'Application'>) {
  return {
    name: application.name,
    description: application.description ?? '',
    redirect_uris: (application.redirect_uris ?? []).join('\n'),
    requested_scopes: application.requested_scopes ?? [],
  }
}

/** Changing an application, against the version it was opened on. */
export function useEditApplication({
  application,
  etag,
}: {
  application: ApiType<'Application'>
  // The read's ETag header: the version this form was opened on.
  etag: string | null
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  // A device is sent back nowhere, so it has no redirect URIs to edit - and none are sent.
  const device = application.authorization_grant_type === DEVICE_GRANT
  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(1, t('auth:validationApplicationNameRequired')),
        description: z.string().trim(),
        redirect_uris: device
          ? z.string().transform((): undefined => undefined)
          : z
              .string()
              .transform(redirectUrisFrom)
              .pipe(z.array(z.string()).min(1, t('auth:validationRedirectUrisRequired'))),
        requested_scopes: z.array(z.string()),
      }),
    [t, device]
  )
  const form = useVersionedFormState(schema, asForm(application), {
    // A save names the version it was opened on, so somebody else's save is not overwritten.
    etag,
    fromServer: (current) => asForm(current as ApiType<'Application'>),
  })
  const {
    formState,
    formErrors,
    handleFormStateEvent,
    handleFormStateValue,
    isSubmitting,
    submit,
    conflict,
    takeTheirs,
    keepMine,
  } = form

  // Saved again, as edited, on the way back from proving who's changing it - unless it changed meanwhile.
  const save = useResumableForm(
    'applications:edit',
    form,
    () =>
      submit((changes, headers) => createApi(apiOrigin()).updateOAuthApplication(application.id, changes, headers), {
        success: t('auth:applicationSaved'),
        failure: t('auth:applicationSaveError'),
        onSuccess: () => router.refresh(),
      }),
    { version: etag, onChanged: () => toast.error(i18next.t('common:staleChanged')) }
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    await save()
  }

  return {
    device,
    handleSubmit,
    formState,
    formErrors,
    handleFormStateEvent,
    handleFormStateValue,
    isSubmitting,
    conflict,
    takeTheirs,
    keepMine,
  }
}
