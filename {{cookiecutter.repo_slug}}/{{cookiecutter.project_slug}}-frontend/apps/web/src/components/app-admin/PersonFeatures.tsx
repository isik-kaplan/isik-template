'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/base/dialog'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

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
  const granting = useIdempotencyKey()
  const revoking = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [feature, setFeature] = useState(declared[0]?.name ?? '')
  const [until, setUntil] = useState('')
  const api = () => createApi(apiOrigin())
  const labelOf = (name: string) => declared.find((each) => each.name === name)?.label ?? name
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const failure = t('auth:personFeatureError')
  // Each resumes on the way back from proving who's acting, with what was asked then.
  const issueGrant = useResumableAct('features:grant', (data: Parameters<ReturnType<typeof api>['grantFeature']>[0]) =>
    submit(() => api().grantFeature(data, granting.keyFor(data)), {
      success: t('auth:personFeatureGranted'),
      failure,
      onSuccess: () => {
        granting.used()
        setOpen(false)
        router.refresh()
      },
    })
  )
  const revoke = useResumableAct('features:revoke', (id: string) =>
    submit(() => api().revokeFeatureGrant(id, revoking.keyFor(id)), {
      success: t('auth:personFeatureRevoked'),
      failure,
      onSuccess: () => {
        revoking.used()
        router.refresh()
      },
    })
  )
  const grantIt = () =>
    issueGrant({ holder, feature, reference: '', expires_at: until ? new Date(until).toISOString() : null })

  const action = mayGrant && declared.length > 0 && (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:personFeatureGrant')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:personFeatureGrantTitle')}</DialogTitle>
        </DialogHeader>
        <Label htmlFor="grant_feature">{t('auth:personFeatureLabel')}</Label>
        <select
          id="grant_feature"
          value={feature}
          onChange={(event) => setFeature(event.target.value)}
          className="h-9 border border-input bg-transparent px-2 text-sm"
        >
          {declared.map((each) => (
            <option key={each.name} value={each.name}>
              {each.label}
            </option>
          ))}
        </select>
        <Label htmlFor="grant_until">{t('auth:personFeatureUntilLabel')}</Label>
        <Input id="grant_until" type="date" value={until} onChange={(event) => setUntil(event.target.value)} />
        <DialogFooter>
          <Button disabled={isSubmitting || !feature} onClick={grantIt}>
            {t('auth:personFeatureGrant')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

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
