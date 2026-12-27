'use client'

import { useRouter } from 'next/navigation'

import { useCallback, useRef, useState } from 'react'

import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import { RemoteCombobox, type RemoteOption } from '@/components/app/RemoteCombobox'
import { Unfold } from '@/components/app/Unfold'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Declared = ApiType<'DeclaredFeature'>

/** Grant one of the declared features - nothing while none is - to `holder`, or with none given to whoever is picked. */
export function GrantFeatureForm({ holder, declared }: { holder?: string; declared: Declared[] }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const granting = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<RemoteOption | null>(null)
  // Unpicked, it's the first declared: the list may arrive after the first render.
  const [feature, setFeature] = useState('')
  const chosen = feature || (declared[0]?.name ?? '')
  const [until, setUntil] = useState('')
  const api = () => createApi(apiOrigin())
  // Each person a search offered, so the one picked shows by name rather than id.
  const offered = useRef(new Map<string, RemoteOption>())
  const searchPeople = useCallback(async (term: string, page: number) => {
    const found = await REMOTE_SOURCES.people(term, page)
    for (const option of found.options) offered.current.set(option.value, option)
    return found
  }, [])
  const to = holder ?? picked?.value ?? ''
  // Resumes on the way back from proving who's acting, with what was asked then.
  const issueGrant = useResumableAct('features:grant', (data: Parameters<ReturnType<typeof api>['grantFeature']>[0]) =>
    submit(() => api().grantFeature(data, granting.keyFor(data)), {
      success: t('auth:personFeatureGranted'),
      failure: t('auth:personFeatureError'),
      onSuccess: () => {
        granting.used()
        setOpen(false)
        setPicked(null)
        router.refresh()
      },
    })
  )
  const grantIt = () =>
    issueGrant({ holder: to, feature: chosen, reference: '', expires_at: until ? new Date(until).toISOString() : null })

  if (declared.length === 0) return null
  return (
    <Unfold
      label={t('auth:personFeatureGrant')}
      title={t('auth:personFeatureGrantTitle')}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button disabled={isSubmitting || !to} onClick={grantIt}>
          {t('auth:personFeatureGrant')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-end gap-4">
        {holder === undefined && (
          <RemoteCombobox
            label={t('auth:featureGrantPersonLabel')}
            value={picked?.value ?? ''}
            valueLabel={picked?.label}
            anyLabel={t('auth:featureGrantPersonNone')}
            placeholder={t('auth:adminPickPlaceholder')}
            searchingLabel={t('auth:adminPickSearching')}
            emptyLabel={t('auth:adminPickEmpty')}
            moreLabel={t('auth:adminPickMore')}
            search={searchPeople}
            onPick={(value) => setPicked(offered.current.get(value) ?? null)}
          />
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="grant_feature">{t('auth:personFeatureLabel')}</Label>
          <select
            id="grant_feature"
            value={chosen}
            onChange={(event) => setFeature(event.target.value)}
            className="h-9 border border-input bg-transparent px-2 text-sm"
          >
            {declared.map((each) => (
              <option key={each.name} value={each.name}>
                {each.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="grant_until">{t('auth:personFeatureUntilLabel')}</Label>
          <Input id="grant_until" type="date" value={until} onChange={(event) => setUntil(event.target.value)} />
        </div>
      </div>
    </Unfold>
  )
}
