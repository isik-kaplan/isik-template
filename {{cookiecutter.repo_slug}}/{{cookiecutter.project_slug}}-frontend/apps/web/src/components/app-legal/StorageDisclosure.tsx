'use client'

import { AnalyticsChoice } from '@/components/app-legal/AnalyticsChoice'
import { StorageAllowed } from '@/components/app-legal/StorageAllowed'

import { useClientTranslation } from '@/i18n/client'
import {
  type Disclosed,
  storageItems,
  storageKindLabels,
  storageLastsLabels,
  storagePurposeLabels,
  storageServices,
  storageSetByLabels,
} from '@/lib/storageDisclosure'

/** Rendered from the disclosure list and what is on, so the page cannot fall behind what the site sets. */
export function StorageDisclosure({ disclosed }: { disclosed: Disclosed }) {
  const { t } = useClientTranslation(['legal'])
  const kinds = storageKindLabels(t)
  const purposes = storagePurposeLabels(t)
  const setBy = storageSetByLabels(t)
  const lasts = storageLastsLabels(t)
  const services = storageServices(t, disclosed)
  const asks = disclosed.analytics?.tool === 'google'
  const columns = [
    t('legal:storageNameColumn'),
    t('legal:storageAllowedColumn'),
    t('legal:storagePurposeColumn'),
    t('legal:storageLastsColumn'),
  ]

  return (
    <div className="flex flex-col gap-10">
      {/* Named as the page is, whose heading stands over it. */}
      <section aria-label={t('legal:storageHeading')} className="flex flex-col gap-6">
        <p>{asks ? t('legal:storageIntroGoogle') : t('legal:storageIntro')}</p>
        <div className="overflow-x-auto">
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
              {storageItems(disclosed).map((item) => (
                <tr key={item.name} className="align-top">
                  <th scope="row" className="py-2.5 pr-5 font-mono font-normal">
                    {item.name}
                  </th>
                  <td className="py-2.5 pr-5">
                    <StorageAllowed item={item} />
                  </td>
                  <td className="min-w-52 py-2.5 pr-5">
                    {purposes[item.purpose]}
                    <small className="mt-0.5 block text-xs text-muted-foreground">
                      {kinds[item.kind]}, {setBy[item.setBy]}
                    </small>
                  </td>
                  <td className="min-w-36 py-2.5">{lasts[item.lasts]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {asks && (
        <section aria-labelledby="analytics-choice-heading" className="flex flex-col gap-3">
          <h2 id="analytics-choice-heading" className="text-xl font-bold">
            {t('legal:analyticsChoiceHeading')}
          </h2>
          <AnalyticsChoice />
        </section>
      )}
      {services.length > 0 && (
        <section aria-labelledby="storage-services-heading" className="flex flex-col gap-3">
          <h2 id="storage-services-heading" className="text-xl font-bold">
            {t('legal:servicesHeading')}
          </h2>
          <p>{t('legal:servicesIntro')}</p>
          <dl className="flex flex-col gap-4 text-sm">
            {services.map(({ name, sent }) => (
              <div key={name}>
                <dt className="font-medium">{name}</dt>
                <dd>{sent}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  )
}
