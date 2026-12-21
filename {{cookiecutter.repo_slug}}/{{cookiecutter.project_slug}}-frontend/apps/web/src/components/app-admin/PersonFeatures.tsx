'use client'

import { useRouter } from 'next/navigation'

import { GrantFeatureDialog } from '@/components/app-admin/GrantFeatureDialog'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { grantSourceLabel, grantStatusLabel } from '@/lib/featureGrants'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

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
  const { t, i18n } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const revoking = useIdempotencyKey()
  const api = () => createApi(apiOrigin())
  const labelOf = (name: string) => declared.find((each) => each.name === name)?.label ?? name
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  // Resumes on the way back from proving who's acting, with what was asked then.
  const revoke = useResumableAct('features:revoke', (id: string) =>
    submit(() => api().revokeFeatureGrant(id, revoking.keyFor(id)), {
      success: t('auth:personFeatureRevoked'),
      failure: t('auth:personFeatureError'),
      onSuccess: () => {
        revoking.used()
        router.refresh()
      },
    })
  )
  const action = mayGrant && <GrantFeatureDialog holder={holder} declared={declared} />

  return (
    <SettingsPanel title={t('auth:personFeaturesTitle')} description={t('auth:personFeaturesHint')} actions={action}>
      {grants.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted-foreground">{t('auth:personFeaturesEmpty')}</p>
      ) : (
        <SettingsRows>
          {grants.map((grant) => (
            <SettingsRow
              key={grant.id}
              label={labelOf(grant.feature)}
              description={`${grantSourceLabel(grant.source, t)} · ${
                grant.expires_at ? when.format(new Date(grant.expires_at)) : t('auth:featureGrantsForever')
              }`}
            >
              <div className="flex items-center gap-2">
                <Badge variant={grant.status === 'active' ? 'secondary' : 'outline'}>
                  {grantStatusLabel(grant.status, t)}
                </Badge>
                {mayGrant && grant.status === 'active' && (
                  <Button variant="outline" size="sm" disabled={isSubmitting} onClick={() => revoke(grant.id)}>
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
