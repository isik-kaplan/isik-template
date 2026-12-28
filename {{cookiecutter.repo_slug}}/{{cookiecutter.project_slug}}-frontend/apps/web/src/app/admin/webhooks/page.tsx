import { listPage } from '@/components/app-admin/pages/listPage'
import { STANDINGS, kindsOf, standingOf } from '@/components/app-webhooks/standing'

import { webhooks } from './resource'

/** Every webhook endpoint, for staff: {% if cookiecutter.webhooks == "users" %}whose it is, {% endif %}where it points, what it is sent and how it stands. */
export default listPage(webhooks, {
  filters: (by, { t }) => [
    by.search(),
    by.one({
      name: 'standing',
      label: t('auth:staffWebhooksStandingFilter'),
      anyLabel: t('auth:staffWebhooksAnyStanding'),
      options: STANDINGS.map((standing) => ({ value: standing, label: standingOf(standing, t).label })),
    }),
{%- if cookiecutter.webhooks == "users" %}
    by.person('owner', t('auth:staffWebhooksOwnerFilter')),
{%- endif %}
  ],
  sort: ['url', 'last_delivery_at'],
  fields: (show, { t }) => [
{%- if cookiecutter.webhooks == "users" %}
    show.person(({ owner: id, owner_email: name }) => ({ id, name }), t('auth:staffWebhooksColumnOwner')),
{%- endif %}
    { ...show.own('url', t('auth:staffWebhooksColumnUrl')), className: 'max-w-80 truncate' },
    show.note(
      (endpoint) => kindsOf(endpoint).join(' · ') || t('auth:staffWebhooksNoKinds'),
      t('auth:staffWebhooksColumnKinds'),
      { wrap: true }
    ),
    show.badge(({ standing }) => standingOf(standing, t), t('auth:staffWebhooksColumnStanding')),
    show.moment('last_delivery_at', t('auth:staffWebhooksColumnLastDelivery'), t('auth:staffWebhooksNever')),
  ],
})
