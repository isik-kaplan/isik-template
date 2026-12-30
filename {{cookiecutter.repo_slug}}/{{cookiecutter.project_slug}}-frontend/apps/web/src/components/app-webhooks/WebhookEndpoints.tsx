'use client'

import { ScopeChecklist } from '@/components/app-applications/ScopeChecklist'
import { ConfirmButton } from '@/components/app/ConfirmButton'
import { EmptyState } from '@/components/app/EmptyState'
import { OneTimeSecret } from '@/components/app/OneTimeSecret'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { type Kind, useWebhookEndpoints } from '@/lib/useWebhookEndpoints'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Endpoint = ApiType<'Endpoint'>
type Versions = ApiType<'WebhookVersions'>

// Parked first: it is off for a reason somebody has to act on, which "paused" would not say.
function standingOf(endpoint: Endpoint, t: Translate) {
  if (endpoint.parked_at) {
    return {
      variant: 'destructive' as const,
      label: t('auth:webhooksParked', { count: endpoint.consecutive_failures }),
    }
  }
  if (endpoint.is_active) return { variant: 'default' as const, label: t('auth:webhooksActive') }
  return { variant: 'secondary' as const, label: t('auth:webhooksPaused') }
}

/** The webhook version an endpoint is sent, and what the ones after it changed. */
function EndpointVersion({ version, versions, t }: { version: number; versions: Versions; t: Translate }) {
  return (
    <div className="text-sm text-muted-foreground">
      <p>{t('auth:webhooksVersion', { version })}</p>
      {versions.changes
        .filter((change) => change.version > version)
        .map((change) => (
          <p key={change.version}>{t('auth:webhooksVersionChanged', change)}</p>
        ))}
    </div>
  )
}

/** The webhook endpoints, and for whoever `mayChange` them a way to register one and what can be done to each. */
export function WebhookEndpoints({
  endpoints,
  kinds,
  versions,
  mayChange,
}: {
  endpoints: Endpoint[]
  kinds: Kind[]
  versions?: Versions
  mayChange: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const {
    choices,
    labelOf,
    toggling,
    moving,
    unparking,
    rotating,
    finishing,
    deleting,
    isActing,
    register,
    issued,
    formState,
    formErrors,
    handleFormStateEvent,
    handleFormStateValue,
    isSubmitting,
  } = useWebhookEndpoints({ kinds })
  return (
    <div className="flex flex-col gap-6">
      {issued && (
        <div role="status" className="flex flex-col gap-2 border border-border bg-card p-5 text-sm">
          <p className="font-semibold">{t('auth:webhooksSecretTitle')}</p>
          <p className="text-muted-foreground">{t('auth:webhooksSecretHint')}</p>
          {issued.secret && <OneTimeSecret value={issued.secret} />}
          {issued.rotated && (
            <>
              <p className="text-muted-foreground">{t('auth:webhooksRotatedHint')}</p>
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                disabled={isActing}
                onClick={() => finishing.run(issued.id)}
              >
                {t('auth:webhooksFinishRotation')}
              </Button>
            </>
          )}
        </div>
      )}

      {mayChange && (
        <SettingsPanel title={t('auth:webhooksAddPanelTitle')} description={t('auth:webhooksAddPanelHint')}>
          <form method="post" onSubmit={register}>
            <div className="flex flex-col gap-4 p-5">
              <div className="flex flex-col gap-2">
                <Label htmlFor="webhook_url">{t('auth:webhooksUrlLabel')}</Label>
                <Input
                  id="webhook_url"
                  name="url"
                  inputMode="url"
                  placeholder="https://example.com/webhooks"
                  value={formState.url}
                  onChange={handleFormStateEvent('url')}
                  errorText={formErrors?.url?.[0]}
                />
              </div>
              <ScopeChecklist
                legend={t('auth:webhooksKindsLabel')}
                scopes={choices}
                value={formState.kinds}
                onChange={handleFormStateValue('kinds')}
                {...refusedBy('webhook_kinds', formErrors?.kinds)}
              />
              <FieldError field="webhook_kinds">{formErrors?.kinds?.[0]}</FieldError>
            </div>
            <div className="flex justify-end border-t border-border bg-muted/30 px-5 py-3">
              <Button type="submit" disabled={isSubmitting}>
                {t('auth:webhooksRegister')}
              </Button>
            </div>
          </form>
        </SettingsPanel>
      )}

      <SettingsPanel title={t('auth:webhooksListPanelTitle')} description={t('auth:webhooksListPanelHint')}>
        {endpoints.length === 0 ? (
          <EmptyState>{t('auth:webhooksEmpty')}</EmptyState>
        ) : (
          <SettingsRows>
            {endpoints.map((endpoint) => {
              const standing = standingOf(endpoint, t)
              // Nothing to say of versions while there is one alone.
              const version = versions && versions.current > versions.oldest ? endpoint.webhook_version : undefined
              const behind = !!versions && (version ?? versions.current) < versions.current
              return (
                <li key={endpoint.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 font-mono text-sm break-all">{endpoint.url}</code>
                    <Badge variant={standing.variant}>{standing.label}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {endpoint.kinds?.map(({ kind }) => labelOf(kind)).join(', ')}
                  </p>
                  {versions && version !== undefined && <EndpointVersion version={version} versions={versions} t={t} />}
                  {mayChange && (
                    <div className="flex flex-wrap gap-2">
                      {versions && version !== undefined && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isActing}
                          onClick={() =>
                            moving.run({ id: endpoint.id, version: behind ? versions.current : version - 1 })
                          }
                        >
                          {behind
                            ? t('auth:webhooksMoveVersion', { version: versions.current })
                            : t('auth:webhooksBackToVersion', { version: version - 1 })}
                        </Button>
                      )}
                      {endpoint.parked_at && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isActing}
                          onClick={() => unparking.run(endpoint.id)}
                        >
                          {t('auth:webhooksUnpark')}
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isActing}
                        onClick={() => toggling.run({ id: endpoint.id, is_active: !endpoint.is_active })}
                      >
                        {endpoint.is_active ? t('auth:webhooksPause') : t('auth:webhooksResume')}
                      </Button>
                      <Button variant="outline" size="sm" disabled={isActing} onClick={() => rotating.run(endpoint.id)}>
                        {t('auth:webhooksRotate')}
                      </Button>
                      <ConfirmButton
                        label={t('auth:webhooksDelete')}
                        title={t('auth:webhooksDeleteTitle')}
                        hint={t('auth:webhooksDeleteHint', { url: endpoint.url })}
                        variant="destructive"
                        destructive
                        disabled={isActing}
                        onConfirm={() => deleting.run(endpoint.id)}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </SettingsRows>
        )}
      </SettingsPanel>
    </div>
  )
}
