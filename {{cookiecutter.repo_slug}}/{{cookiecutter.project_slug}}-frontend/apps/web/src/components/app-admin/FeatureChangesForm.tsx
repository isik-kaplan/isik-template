'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useId, useState } from 'react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Changes = ApiType<'FeatureChanges'>
type Column = ApiType<'EffectColumn'>
// What a column shows while it is set - typed text, or a switch - and undefined while it inherits.
type Shown = string | boolean | undefined
type Draft = Record<string, Record<string, Shown>>
type Sent = { feature: string | null; offered?: boolean; effects: Record<string, Record<string, unknown>> }

function shownOf(column: Column, value: unknown): Exclude<Shown, undefined> {
  if (column.kind === 'boolean') return Boolean(value)
  if (column.kind === 'list') return (value as unknown[]).join(', ')
  return String(value)
}

// Numbers go as typed, for the backend to read or refuse; a list goes as its items.
function sentOf(column: Column, shown: Exclude<Shown, undefined>): unknown {
  if (column.kind === 'list')
    return String(shown)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  return shown
}

function draftOf(changes: Changes): Draft {
  return Object.fromEntries(
    changes.effects.map((effect) => [
      effect.key,
      Object.fromEntries(
        effect.columns.map((column) => [
          column.name,
          column.name in effect.sets ? shownOf(column, effect.sets[column.name]) : undefined,
        ])
      ),
    ])
  )
}

/** What a feature changes in each effect, and whether it is offered - or, for no feature, what everyone
 * gets. A column it leaves unset inherits the baseline. Without `mayChange` it is shown, not offered. */
export function FeatureChangesForm({ changes, mayChange }: { changes: Changes; mayChange: boolean }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const id = useId()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const saved = draftOf(changes)
  const [draft, setDraft] = useState<Draft>(saved)
  const [offered, setOffered] = useState(changes.offered)
  const baseline = changes.feature === null

  const effects: Sent['effects'] = {}
  for (const effect of changes.effects) {
    for (const column of effect.columns) {
      const now = draft[effect.key][column.name]
      if (now === saved[effect.key][column.name]) continue
      effects[effect.key] = { ...effects[effect.key], [column.name]: now === undefined ? null : sentOf(column, now) }
    }
  }
  const sent: Sent = {
    feature: changes.feature,
    ...(offered !== changes.offered ? { offered: Boolean(offered) } : {}),
    effects,
  }
  const unchanged = !('offered' in sent) && Object.keys(effects).length === 0

  const save = useResumableAct('feature-changes:save', (body: Sent) =>
    submit(() => createApi(apiOrigin()).changeFeature(body, saving.keyFor(body)), {
      success: t('auth:featureChangesSaved'),
      failure: t('auth:featureChangesSaveError'),
      onSuccess: () => {
        saving.used()
        router.refresh()
      },
    })
  )

  function put(key: string, name: string, value: Shown) {
    setDraft((before) => ({ ...before, [key]: { ...before[key], [name]: value } }))
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    await save(sent)
  }

  return (
    <form method="post" onSubmit={handleSubmit}>
      {!baseline && (
        <div className="flex items-start gap-2 p-4 text-sm">
          <input
            type="checkbox"
            id={`${id}-offered`}
            className="mt-1"
            checked={Boolean(offered)}
            disabled={!mayChange}
            aria-describedby={`${id}-offered-hint`}
            onChange={(event) => setOffered(event.target.checked)}
          />
          <span className="flex flex-col">
            <label htmlFor={`${id}-offered`}>{t('auth:featureChangesOffered')}</label>
            <span id={`${id}-offered-hint`} className="text-muted-foreground">
              {t('auth:featureChangesOfferedHint')}
            </span>
          </span>
        </div>
      )}
      {changes.effects.length === 0 && (
        <p className="border-t border-border p-4 text-sm text-muted-foreground">{t('auth:featureChangesNone')}</p>
      )}
      {changes.effects.map((effect) => (
        <fieldset key={effect.key} className="border-t border-border p-4">
          <legend className="float-left mb-3 w-full text-sm font-medium capitalize">{effect.label}</legend>
          <div className="clear-left flex flex-col gap-4">
            {effect.columns.map((column) => {
              const value = draft[effect.key][column.name]
              const inherited = shownOf(column, column.baseline)
              const differs = t(changes.adds ? 'auth:featureChangesAdds' : 'auth:featureChangesSets')
              return (
                <div key={column.name} className="flex flex-col gap-2 text-sm">
                  <span className="font-medium capitalize">{column.label}</span>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`${column.label}: ${differs}`}
                      checked={value !== undefined}
                      disabled={!mayChange}
                      onChange={(event) => put(effect.key, column.name, event.target.checked ? inherited : undefined)}
                    />
                    {differs}
                  </label>
                  {value === undefined && (
                    <span className="text-muted-foreground">
                      {t(baseline ? 'auth:featureChangesDeclared' : 'auth:featureChangesInherits', {
                        value: String(inherited),
                      })}
                    </span>
                  )}
                  {typeof value === 'boolean' && (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={value}
                        disabled={!mayChange}
                        onChange={(event) => put(effect.key, column.name, event.target.checked)}
                      />
                      {t('auth:featureChangesOn', { name: column.label })}
                    </label>
                  )}
                  {typeof value === 'string' && (
                    <Input
                      aria-label={column.label}
                      className="max-w-xs"
                      inputMode={column.kind === 'integer' || column.kind === 'number' ? 'decimal' : undefined}
                      value={value}
                      disabled={!mayChange}
                      onChange={(event) => put(effect.key, column.name, event.target.value)}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </fieldset>
      ))}
      {mayChange && (
        <div className="flex justify-end border-t border-border px-4 py-3">
          <Button type="submit" disabled={isSubmitting || unchanged}>
            {t('auth:featureChangesSave')}
          </Button>
        </div>
      )}
    </form>
  )
}
