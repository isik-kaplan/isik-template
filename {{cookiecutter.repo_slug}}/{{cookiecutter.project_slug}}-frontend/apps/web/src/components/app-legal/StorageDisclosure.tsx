'use client'

import { StorageChoices } from '@/components/app-legal/StorageChoices'

import { useClientTranslation } from '@/i18n/client'
import { type Disclosed, storageItems, storageServices } from '@/lib/storageDisclosure'

/** Rendered from the disclosure list and what is on, so the page cannot fall behind what the site sets. */
export function StorageDisclosure({ disclosed }: { disclosed: Disclosed }) {
  const { t } = useClientTranslation(['legal'])
  const services = storageServices(t, disclosed)
  const asks = disclosed.analytics?.tool === 'google'

  return (
    <div className="flex flex-col gap-10">
      {/* Named as the page is, whose heading stands over it. */}
      <section aria-label={t('legal:storageHeading')} className="flex flex-col gap-6">
        <p>{asks ? t('legal:storageIntroGoogle') : t('legal:storageIntro')}</p>
        <StorageChoices items={storageItems(disclosed)} />
      </section>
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
