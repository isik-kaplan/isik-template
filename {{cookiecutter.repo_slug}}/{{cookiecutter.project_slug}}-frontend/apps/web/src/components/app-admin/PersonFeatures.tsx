'use client'

import { GrantFeatureForm } from '@/components/app-admin/GrantFeatureForm'
import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { grantSourceLabel, grantStatusLabel } from '@/lib/featureGrants'
import { useWhen } from '@/lib/useDays'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Grant = ApiType<'FeatureGrant'>
type Declared = ApiType<'DeclaredFeature'>

/** A person's feature grants, and - for holders of `features:grant:feature` - granting one and revoking one. */
export function PersonFeatures({
  holder,
  grants,
  declared,
  mayGrant,
}: {
  holder: string
  grants: Grant[]
  declared: Declared[]
  mayGrant: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const labelOf = (name: string) => declared.find((each) => each.name === name)?.label ?? name
  const { date } = useWhen()
  const { run: revoke, isRunning } = usePageAct(
    'features:revoke',
    (api, id: string, { key }) => api.revokeFeatureGrant(id, key),
    { said: () => ({ done: t('auth:personFeatureRevoked'), failed: t('auth:personFeatureError') }) }
  )
  const action = mayGrant && <GrantFeatureForm holder={holder} declared={declared} />

  return (
    <SettingsPanel title={t('auth:personFeaturesTitle')} description={t('auth:personFeaturesHint')} actions={action}>
      {grants.length === 0 ? (
        <EmptyState>{t('auth:personFeaturesEmpty')}</EmptyState>
      ) : (
        <SettingsRows>
          {grants.map((grant) => (
            <SettingsRow
              key={grant.id}
              label={labelOf(grant.feature)}
              description={`${grantSourceLabel(grant.source, t)} · ${
                grant.expires_at ? date(grant.expires_at) : t('auth:featureGrantsForever')
              }`}
            >
              <div className="flex items-center gap-2">
                <Badge variant={grant.status === 'active' ? 'secondary' : 'outline'}>
                  {grantStatusLabel(grant.status, t)}
                </Badge>
                {mayGrant && grant.status === 'active' && (
                  <Button variant="outline" size="sm" disabled={isRunning} onClick={() => revoke(grant.id)}>
                    {t('auth:personFeatureRevoke')}
                  </Button>
                )}
              </div>
            </SettingsRow>
          ))}
        </SettingsRows>
      )}
    </SettingsPanel>
  )
}
