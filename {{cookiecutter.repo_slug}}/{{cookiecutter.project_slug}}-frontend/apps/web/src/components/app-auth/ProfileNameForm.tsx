'use client'

import { ConflictNotice } from '@/components/app/ConflictNotice'
import { SaveActions } from '@/components/app/EditMode'
import { FieldError } from '@/components/base/field-error'

import { useProfileNames } from '@/lib/useProfileNames'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { NameFields } from './NameFields'

// The read's ETag; null for the session's fallback copy, so a save is refused (428).
export type ProfileUser = Pick<ApiType<'User'>, 'email' | 'first_name' | 'last_name'> & {
  username?: string | null
  etag: string | null
}

export function ProfileNameForm({ user, onSaved }: { user: ProfileUser; onSaved: (user: ProfileUser) => void }) {
  const { shown, form, handleSubmit, isSubmitting, conflict } = useProfileNames({ user, onSaved })

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <NameFields shown={shown} values={form.formState} errors={form.formErrors} onChange={form.handleFormStateEvent} />
      <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
      <ConflictNotice {...conflict} disabled={isSubmitting} />
      <SaveActions isSubmitting={isSubmitting} />
    </form>
  )
}
