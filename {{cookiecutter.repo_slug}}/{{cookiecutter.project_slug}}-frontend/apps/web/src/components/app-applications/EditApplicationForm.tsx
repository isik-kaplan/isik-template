'use client'

import { ConflictNotice } from '@/components/app/ConflictNotice'
import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { useEditApplication } from '@/lib/useEditApplication'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { type Scope, ScopeChecklist } from './ScopeChecklist'
import { FIELD_CLASS } from './fieldClass'

/** Editing an application. Changing its redirect URIs or asking for more needs its owner to prove it is them. */
export function EditApplicationForm({
  application,
  etag,
  scopes,
}: {
  application: ApiType<'Application'>
  // The read's ETag header: the version this form was opened on.
  etag: string | null
  scopes: Scope[]
}) {
  const { t } = useClientTranslation(['auth'])
  const {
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
  } = useEditApplication({ application, etag })
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="application_name">{t('auth:registerApplicationNameLabel')}</Label>
        <Input
          id="application_name"
          name="name"
          value={formState.name}
          onChange={handleFormStateEvent('name')}
          errorText={formErrors?.name?.[0]}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="application_description">{t('auth:applicationDescriptionLabel')}</Label>
        <textarea
          id="application_description"
          name="description"
          rows={2}
          className={FIELD_CLASS}
          value={formState.description}
          onChange={handleFormStateEvent('description')}
        />
      </div>
      {!device && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="application_redirect_uris">{t('auth:registerApplicationRedirectUrisLabel')}</Label>
          <textarea
            id="application_redirect_uris"
            name="redirect_uris"
            rows={2}
            className={FIELD_CLASS}
            value={formState.redirect_uris}
            onChange={handleFormStateEvent('redirect_uris')}
            {...refusedBy('application_redirect_uris', formErrors?.redirect_uris)}
          />
          <FieldError field="application_redirect_uris">{formErrors?.redirect_uris?.[0]}</FieldError>
        </div>
      )}
      <ScopeChecklist
        legend={t('auth:applicationRequestedScopesLabel')}
        scopes={scopes}
        value={formState.requested_scopes}
        onChange={handleFormStateValue('requested_scopes')}
      />
      <FieldError>{formErrors?.non_field_errors?.[0]}</FieldError>
      <ConflictNotice conflict={conflict} takeTheirs={takeTheirs} keepMine={keepMine} disabled={isSubmitting} />
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:applicationSave')}
      </Button>
    </form>
  )
}
