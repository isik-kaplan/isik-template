# Billing and entitlements

People subscribe in the mobile app through the App Store or Google Play, by way of RevenueCat. What a purchase opens is a
[feature](features.md) the backend grants, so nothing in the code asks which store sold it, and staff or a trial can grant
the same feature without one.

{% if cookiecutter.include_mobile -%}
In the app, Profile > Membership shows the subscription, the plans on offer, and how to restore or manage a purchase.
{% else -%}
This project was generated without the mobile app, which is where a purchase is made. The backend's half is here, for an
app of your own.
{% endif %}
## Switching it on

`{{ cookiecutter.config_prefix }}__BILLING__ENABLED`, {{ "on" if cookiecutter.billing == "on" else "off" }} by default{% if cookiecutter.include_mobile %}, and `EXPO_PUBLIC_BILLING_ENABLED` for the app's build{% endif %}. The rest is in
[settings](settings.md#billing):

- `{{ cookiecutter.config_prefix }}__BILLING__BACKEND`: who tells of purchases, `revenuecat` by default.
- `{{ cookiecutter.config_prefix }}__BILLING__WEBHOOK_SECRETS`: the Authorization value set on RevenueCat's webhook. Unset,
  every webhook is refused.
- `{{ cookiecutter.config_prefix }}__BILLING__ENTITLEMENTS`: which feature each entitlement grants, as `pro=pro` pairs. An entitlement
  not named grants nothing.
- `{{ cookiecutter.config_prefix }}__BILLING__PRODUCTS`: which feature a product grants when its event names no entitlement, as
  `acme_pro_yearly=pro` pairs. It keeps somebody who paid from getting nothing after a slip in the store's setup.
- `{{ cookiecutter.config_prefix }}__BILLING__PERIODS`: each product's period, as `acme_pro_yearly=yearly` pairs, for showing alone.
- `{{ cookiecutter.config_prefix }}__BILLING__LEEWAY_HOURS`: how long past the store's expiry a grant lasts, so a renewal told late cuts
  nobody off.
{% if cookiecutter.include_mobile %}
[SETUP.md](../SETUP.md#subscriptions) has the steps in RevenueCat.
{% endif %}
## How it works

1. RevenueCat posts each purchase event to `/v0/inbound/purchases/`. It is checked, stored once and answered at once.
2. A task hands it to `apps/billing/handling.py`, which grants or revokes the features of its entitlements, until the
   period paid for ends plus the leeway. A renewal and a cancellation settle the same grant.
3. The person is told when a plan starts, changes or is cancelled, with the last day it runs; when a payment fails, the
   plan or its trial ends or a purchase is refunded; and a day before a free trial becomes a paid plan. Renewals are
   told only to whoever turns that on. The stores send the receipts.

`Subscription` (`/v0/subscriptions/`) is what the store last said, for showing, `store` naming who sold it. It never
decides access.

Stores leave things out, and tell late. An event that doesn't say when it happened counts from when it came. One that
names no purchase goes to the person's subscription to that product. A start or a renewal that arrives once its period and
the leeway are over ends the plan instead of opening it, and nobody is told of it.

## Selling something

Declare the feature and check it, as in [features](features.md#adding-a-feature):

```python
# apps/features/declarations.py
PRO = declare_feature("pro", label=_("Pro"), description=_("Everything, without limits."))
```

Then map the store's entitlement to it, `{{ cookiecutter.config_prefix }}__BILLING__ENTITLEMENTS=pro=pro`{% if cookiecutter.include_mobile %}, and the same pairs in
`EXPO_PUBLIC_BILLING_ENTITLEMENTS`. In the app, wrap the screen, or the part of one, that needs it:

```tsx
import { NeedsFeature, Screen, Text } from '@/components'

export default function Insights() {
  return (
    <Screen testID="insights" back>
      <NeedsFeature feature="pro">
        <Text testID="insights-open">...</Text>
      </NeedsFeature>
    </Screen>
  )
}
```

Whoever lacks the feature sees `components/Paywall.tsx`, a plain page leading to the plans; pass a `paywall` to show one of
your own. The backend is asked again each time the screen is come back to. Offline, what is open stays open, and
somebody it can't check for is told so and offered a retry, not a plan.

`NeedsFeature` only decides what is shown. The API behind the screen must check the feature itself:

```python
permission_classes = [IsAuthenticated, HasFeature(PRO)]
```
{%- else %}.
{%- endif %}

To sell through something other than RevenueCat, write a `StoreBackend` (`apps/billing/store_backend.py`), as
`apps/billing/revenuecat.py` is, name it in `BILLING_BACKENDS` in `settings.py`, and set
`{{ cookiecutter.config_prefix }}__BILLING__BACKEND` to that name. Its `period(event)` may work a plan's period out in a way of your own. The webhook's address and what the features open stay as they
are. Leave the old one listed while grants from it are left.{% if cookiecutter.include_mobile %} The app buys through `lib/purchases.ts`, which needs the new
provider too.{% endif %}

## Watch out for

- A mapping to a feature that isn't declared stops the start.
- Deleting an account cancels nothing in the store. The person is warned before, and told after, while a plan renews.
- Turning billing off keeps the grants already made. They end when they were going to.
- What the stores sent, and what failed, is in the admin: see [store events](store-events.md).
