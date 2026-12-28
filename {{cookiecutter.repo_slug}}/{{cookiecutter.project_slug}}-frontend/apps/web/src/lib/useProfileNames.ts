'use client'

import { useMemo } from 'react'
import type React from 'react'
{% if cookiecutter.offline != "excluded" %}
import { changedNames, nameSchema, shownNames } from '@/components/app-auth/NameFields'
{%- else %}
import { nameSchema, shownNames } from '@/components/app-auth/NameFields'
{%- endif %}
import type { ProfileUser } from '@/components/app-auth/ProfileNameForm'
import { useEditMode } from '@/components/app/EditMode'
{%- if cookiecutter.offline != "excluded" %}
import { useOffline } from '@/components/app/OfflineProvider'
{%- endif %}

import { useClientTranslation } from '@/i18n/client'
{%- if cookiecutter.offline != "excluded" %}
import { useSession } from '@/lib/SessionContext'
{%- endif %}
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { editableNames } from '@/lib/names'
{%- if cookiecutter.offline != "excluded" %}
import { sendLater } from '@/lib/offline'
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
import { throwAMistake, useVersionedFormState } from '@/lib/submit'
{%- else %}
import { useVersionedFormState } from '@/lib/submit'
{%- endif %}

{% if cookiecutter.offline != "excluded" -%}
import { toast } from 'sonner'
{% endif -%}
import { z } from 'zod'

/** Changing one's own names, against the version they were read at. */
export function useProfileNames({ user, onSaved }: { user: ProfileUser; onSaved: (user: ProfileUser) => void }) {
  const { t } = useClientTranslation(['auth'])
  const { stop } = useEditMode()
{%- if cookiecutter.offline != "excluded" %}
  const { copy } = useOffline()
  const session = useSession()
{%- endif %}
  const shown = editableNames(user)
  const schema = useMemo(() => z.object(nameSchema(t)), [t])
  const { formState, formErrors, handleFormStateEvent, isSubmitting, submit, conflict, takeTheirs, keepMine } =
    useVersionedFormState(
      schema,
      // Optional in the document because a write may leave them out; a read always carries both.
      { first_name: user.first_name ?? '', last_name: user.last_name ?? '', username: user.username ?? '' },
      // So another tab's save is not overwritten.
      { etag: user.etag }
    )

{%- if cookiecutter.offline != "excluded" %}
  /** No answer at all: the names wait on the device, where it holds a copy. */
  async function saveLater() {
    const changes = changedNames(schema.parse(formState), user, shown)
    if (session && (await sendLater(copy, (held) => held.update('profile', session.user.id, changes)))) {
      toast.info(t('auth:offlineWaits'))
      onSaved({ ...user, ...changes })
      stop()
      return
    }
    toast.error(t('auth:profileDetailsSaveError'))
  }

{%- endif %}
  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
{%- if cookiecutter.offline != "excluded" %}
    try {
      await submit((names, headers) => createApi(apiOrigin()).updateMe(shownNames(names, shown), headers), {
        failure: t('auth:profileDetailsSaveError'),
        // The save's ETag goes with it.
        onSuccess: ({ data }, { etag }) => {
          onSaved({ ...data, etag })
          stop()
        },
      })
    } catch (error) {
      throwAMistake(error)
      await saveLater()
    }
{%- else %}
    await submit((names, headers) => createApi(apiOrigin()).updateMe(shownNames(names, shown), headers), {
      failure: t('auth:profileDetailsSaveError'),
      // The save's ETag goes with it.
      onSuccess: ({ data }, { etag }) => {
        onSaved({ ...data, etag })
        stop()
      },
    })
{%- endif %}
  }

  return {
    shown,
    form: { formState, formErrors, handleFormStateEvent },
    handleSubmit,
    isSubmitting,
    conflict: { conflict, takeTheirs, keepMine },
  }
}
