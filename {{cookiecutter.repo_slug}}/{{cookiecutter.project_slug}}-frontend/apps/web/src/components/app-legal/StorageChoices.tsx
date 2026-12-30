'use client'

import { useState } from 'react'

import { ChevronDown } from 'lucide-react'

import { StorageTickBox } from '@/components/app-legal/StorageTickBox'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import {
  type StorageItem,
  storageGroupHints,
  storageGroupLabels,
  storageKindLabels,
  storageLastsLabels,
  storagePurposeLabels,
  storageSetByLabels,
} from '@/lib/storageDisclosure'
import { type StorageGroup, groupOf, useStorageDraft } from '@/lib/useStorageDraft'

/** Everything the site stores, by group: one tick for each, and one for each thing in it once it is open. */
export function StorageChoices({ items }: { items: StorageItem[] }) {
  const { t } = useClientTranslation(['legal'])
  const labels = storageGroupLabels(t)
  const hints = storageGroupHints(t)
  const kinds = storageKindLabels(t)
  const purposes = storagePurposeLabels(t)
  const setBy = storageSetByLabels(t)
  const lasts = storageLastsLabels(t)
  const { ticks, answers, changed, tick, reset, save } = useStorageDraft(items)
  const [saved, setSaved] = useState(false)
  const said = { needed: t('legal:storageNeeded'), notUsed: t('legal:storageNotUsed') }
  const columns = [
    t('legal:storageAllowedColumn'),
    t('legal:storagePurposeColumn'),
    t('legal:storageNameColumn'),
    t('legal:storageLastsColumn'),
  ]
  const groups = (Object.keys(labels) as StorageGroup[])
    .map((group) => ({ group, ticks: ticks.filter(({ item }) => groupOf(item) === group) }))
    .filter(({ ticks }) => ticks.length > 0)

  const draft = (change: () => void) => () => {
    setSaved(false)
    change()
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map(({ group, ticks }) => (
        <div key={group} className="flex items-start gap-3 border border-border p-4">
          <span className="flex h-7 items-center">
            <StorageTickBox
              label={t('legal:storageAllow', { name: labels[group] })}
              ticks={ticks}
              answers={answers}
              onTick={(on) =>
                draft(() =>
                  tick(
                    ticks.map(({ item }) => item),
                    on
                  )
                )()
              }
            />
          </span>
          <details className="group min-w-0 flex-1">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span className="flex flex-col gap-0.5">
                <span className="text-lg font-semibold">{labels[group]}</span>
                <span className="text-sm text-muted-foreground">{hints[group]}</span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {columns.map((column) => (
                      <th key={column} scope="col" className="py-2.5 pr-5 font-medium whitespace-nowrap">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ticks.map((each) => (
                    <tr key={each.item.name} className="align-top">
                      <td className="py-2.5 pr-5">
                        <span className="flex min-h-5 items-center gap-2 whitespace-nowrap">
                          <StorageTickBox
                            label={t('legal:storageAllow', { name: each.item.name })}
                            ticks={[each]}
                            answers={answers}
                            onTick={(on) => draft(() => tick([each.item], on))()}
                          />
                          <span className="text-muted-foreground">{each.fixed && said[each.fixed]}</span>
                        </span>
                      </td>
                      <td className="min-w-52 py-2.5 pr-5">
                        {purposes[each.item.purpose]}
                        <small className="mt-0.5 block text-xs text-muted-foreground">
                          {kinds[each.item.kind]}, {setBy[each.item.setBy]}
                        </small>
                      </td>
                      <th scope="row" className="py-2.5 pr-5 font-mono font-normal">
                        {each.item.name}
                      </th>
                      <td className="min-w-36 py-2.5">{lasts[each.item.lasts]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={!answers} onClick={draft(() => tick(items, true))}>
          {t('legal:storageAllowAll')}
        </Button>
        <Button variant="outline" disabled={!answers} onClick={draft(() => tick(items, false))}>
          {t('legal:storageDisallowAll')}
        </Button>
        <Button variant="outline" disabled={!answers} onClick={draft(reset)}>
          {t('legal:storageReset')}
        </Button>
        <Button disabled={!answers} onClick={() => void save().then(() => setSaved(true))}>
          {t('legal:storageSave')}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {changed && t('legal:storageNotSaved')}
          {!changed && saved && t('legal:storageSaved')}
        </p>
      </div>
    </div>
  )
}
