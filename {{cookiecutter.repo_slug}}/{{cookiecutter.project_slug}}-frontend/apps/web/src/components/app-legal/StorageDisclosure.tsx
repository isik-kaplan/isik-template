'use client'

import { AnalyticsChoice } from '@/components/app-legal/AnalyticsChoice'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/base/card'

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
    t('legal:storageKindColumn'),
    t('legal:storagePurposeColumn'),
    t('legal:storageSetByColumn'),
    t('legal:storageLastsColumn'),
  ]

  return (
    <>
      <section aria-labelledby="storage-disclosure-heading">
        <Card>
          <CardHeader>
            <h2 id="storage-disclosure-heading" className="leading-none font-semibold">
              {t('legal:storageHeading')}
            </h2>
            <CardDescription>{asks ? t('legal:storageIntroGoogle') : t('legal:storageIntro')}</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  {columns.map((column) => (
                    <th key={column} scope="col" className="py-2 pr-4 font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {storageItems(disclosed).map((item) => (
                  <tr key={item.name}>
                    <th scope="row" className="py-2 pr-4 font-mono font-normal">
                      {item.name}
                    </th>
                    <td className="py-2 pr-4">{kinds[item.kind]}</td>
                    <td className="py-2 pr-4">{purposes[item.purpose]}</td>
                    <td className="py-2 pr-4">{setBy[item.setBy]}</td>
                    <td className="py-2 pr-4">{lasts[item.lasts]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
      {asks && (
        <section aria-labelledby="analytics-choice-heading">
          <Card>
            <CardHeader>
              <h2 id="analytics-choice-heading" className="leading-none font-semibold">
                {t('legal:analyticsChoiceHeading')}
              </h2>
            </CardHeader>
            <CardContent className="text-sm">
              <AnalyticsChoice />
            </CardContent>
          </Card>
        </section>
      )}
      {services.length > 0 && (
        <section aria-labelledby="storage-services-heading">
          <Card>
            <CardHeader>
              <h2 id="storage-services-heading" className="leading-none font-semibold">
                {t('legal:servicesHeading')}
              </h2>
              <CardDescription>{t('legal:servicesIntro')}</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-4 text-sm">
                {services.map(({ name, sent }) => (
                  <div key={name}>
                    <dt className="font-medium">{name}</dt>
                    <dd>{sent}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </section>
      )}
    </>
  )
}
