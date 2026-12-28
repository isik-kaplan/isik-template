'use client'

import { useCallback, useRef, useState } from 'react'

import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import { RemoteCombobox, type RemoteOption } from '@/components/app/RemoteCombobox'
import { Unfold } from '@/components/app/Unfold'
import { ChoiceField, TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import type { Api, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Declared = ApiType<'DeclaredFeature'>

/** Grant one of the declared features - nothing while none is - to `holder`, or with none given to whoever is picked. */
export function GrantFeatureForm({ holder, declared }: { holder?: string; declared: Declared[] }) {
  const { t } = useClientTranslation(['auth'])
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<RemoteOption | null>(null)
  // Unpicked, it's the first declared: the list may arrive after the first render.
  const [feature, setFeature] = useState('')
  const chosen = feature || (declared[0]?.name ?? '')
  const [until, setUntil] = useState('')
  // Each person a search offered, so the one picked shows by name rather than id.
  const offered = useRef(new Map<string, RemoteOption>())
  const searchPeople = useCallback(async (term: string, page: number) => {
    const found = await REMOTE_SOURCES.people(term, page)
    for (const option of found.options) offered.current.set(option.value, option)
    return found
  }, [])
  const to = holder ?? picked?.value ?? ''
  const { run, isRunning } = usePageAct(
    'features:grant',
    (api, asked: Parameters<Api['grantFeature']>[0], { key }) => api.grantFeature(asked, key),
    {
      said: () => ({ done: t('auth:personFeatureGranted'), failed: t('auth:personFeatureError') }),
      onDone: () => {
        setOpen(false)
        setPicked(null)
      },
    }
  )
  const grantIt = () =>
    run({ holder: to, feature: chosen, reference: '', expires_at: until ? new Date(until).toISOString() : null })

  if (declared.length === 0) return null
  return (
    <Unfold
      label={t('auth:personFeatureGrant')}
      title={t('auth:personFeatureGrantTitle')}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button disabled={isRunning || !to} onClick={grantIt}>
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
        <ChoiceField
          id="grant_feature"
          label={t('auth:personFeatureLabel')}
          value={chosen}
          options={declared.map((each) => ({ value: each.name, label: each.label }))}
          onValue={setFeature}
        />
        <TextField
          id="grant_until"
          type="date"
          label={t('auth:personFeatureUntilLabel')}
          value={until}
          onValue={setUntil}
        />
      </div>
    </Unfold>
  )
}
