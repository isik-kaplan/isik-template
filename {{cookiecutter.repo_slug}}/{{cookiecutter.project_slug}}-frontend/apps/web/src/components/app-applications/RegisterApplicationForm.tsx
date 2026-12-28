'use client'

import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { DEVICE_GRANT, grantLabel } from '@/lib/applicationGrant'
import { useRegisterApplication } from '@/lib/useRegisterApplication'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { type Scope, ScopeChecklist } from './ScopeChecklist'
import { FIELD_CLASS } from './fieldClass'

export function RegisterApplicationForm({
  scopes,
  onRegistered,
}: {
  scopes: Scope[]
  onRegistered: (application: ApiType<'Application'>) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const { device, handleSubmit, formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting } =
    useRegisterApplication({ onRegistered })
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
      <div className="flex flex-col gap-2">
        <Label htmlFor="application_grant">{t('auth:registerApplicationGrantLabel')}</Label>
        <select
          id="application_grant"
          name="authorization_grant_type"
          className={FIELD_CLASS}
          value={formState.authorization_grant_type}
          onChange={handleFormStateEvent('authorization_grant_type')}
        >
          <option value="authorization-code">{grantLabel('authorization-code', t)}</option>
          <option value={DEVICE_GRANT}>{grantLabel(DEVICE_GRANT, t)}</option>
        </select>
        {device && <p className="text-sm text-muted-foreground">{t('auth:registerApplicationDeviceHint')}</p>}
      </div>
      {!device && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="application_client_type">{t('auth:registerApplicationTypeLabel')}</Label>
            <select
              id="application_client_type"
              name="client_type"
              className={FIELD_CLASS}
              value={formState.client_type}
              onChange={handleFormStateEvent('client_type')}
            >
              <option value="confidential">{t('auth:registerApplicationTypeConfidential')}</option>
              <option value="public">{t('auth:registerApplicationTypePublic')}</option>
            </select>
          </div>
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
        </>
      )}
      <ScopeChecklist
        legend={t('auth:applicationRequestedScopesLabel')}
        scopes={scopes}
        value={formState.requested_scopes}
        onChange={handleFormStateValue('requested_scopes')}
      />
      <FieldError>{formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:registerApplicationSubmit')}
      </Button>
    </form>
  )
}
