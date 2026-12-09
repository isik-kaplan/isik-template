import { notFound } from 'next/navigation'

import { WebhookEndpoints } from '@/components/app-webhooks/WebhookEndpoints'
import { PageTitle } from '@/components/app/PageTitle'

import { sUseTranslation } from '@/i18n'
import { mayChangeWebhooks, maySeeWebhooks } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

/** Where notifications are POSTed{% if cookiecutter.webhooks == "staff" %}, for the whole deployment{% endif %}. */
export default async function WebhooksPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeWebhooks(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const [endpoints, kinds] = await Promise.all([api.notificationEndpoints(), api.notificationKinds()])

  return (
    <>
      <PageTitle description={t('auth:webhooksDescription')}>{t('auth:webhooksTitle')}</PageTitle>
      <WebhookEndpoints
        endpoints={endpoints.data?.results ?? []}
        kinds={kinds.data ?? []}
        mayChange={mayChangeWebhooks(me)}
      />
    </>
  )
}
