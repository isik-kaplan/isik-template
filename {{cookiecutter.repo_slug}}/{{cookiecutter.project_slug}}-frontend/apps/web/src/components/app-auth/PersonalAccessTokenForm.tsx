'use client'

import { type Scope, ScopeChecklist } from '@/components/app-applications/ScopeChecklist'
import { FIELD_CLASS } from '@/components/app-applications/fieldClass'
import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { EXPIRIES, useMakeToken } from '@/lib/useMakeToken'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Making a token; the backend first sends them off to prove it is them. */
export function PersonalAccessTokenForm({
  scopes,
  onMade,
  onCancel,
}: {
  scopes: Scope[]
  onMade: (token: ApiType<'PersonalAccessToken'>) => void
  onCancel: () => void
}) {
  const { t } = useClientTranslation(['auth'])
  const { labels, handleSubmit, formState, formErrors, handleFormStateEvent, handleFormStateValue, isSubmitting } =
    useMakeToken({ onMade })
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="token_name">{t('auth:profileTokensNameLabel')}</Label>
        <Input
          id="token_name"
          name="name"
          value={formState.name}
          onChange={handleFormStateEvent('name')}
          errorText={formErrors?.name?.[0]}
        />
      </div>
      <ScopeChecklist
        legend={t('auth:profileTokensScopesLabel')}
        scopes={scopes}
        value={formState.scopes}
        onChange={handleFormStateValue('scopes')}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor="token_expiry">{t('auth:profileTokensExpiryLabel')}</Label>
        <select
          id="token_expiry"
          name="expiry"
          className={FIELD_CLASS}
          value={formState.expiry}
          onChange={handleFormStateEvent('expiry')}
        >
          {EXPIRIES.map((expiry) => (
            <option key={expiry} value={expiry}>
              {labels[expiry]}
            </option>
          ))}
        </select>
      </div>
      <FieldError>{formErrors?.non_field_errors?.[0]}</FieldError>
      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {t('auth:profileTokensSubmit')}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('auth:profileTokensCancel')}
        </Button>
      </div>
    </form>
  )
}
