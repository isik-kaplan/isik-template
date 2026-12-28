# Webhooks

{% if cookiecutter.webhooks == "users" -%}
Anybody signed in can have their own notifications sent to URLs of theirs, registered on the web app's `/webhooks` page.
An endpoint is sent only its owner's notices.
{%- else -%}
The deployment's notices, sent to URLs that staff register on the web app's `/webhooks` page. Staff see the endpoints;
registering or changing one takes `notifications:manage:webhook_endpoint`.
{%- endif %}

## Switching it

`{{ cookiecutter.config_prefix }}__WEBHOOKS__ENABLED`, {{ "on" if cookiecutter.webhooks_enabled == "on" else "off" }} by default. Off, no endpoint is served or sent anything, and the
ones registered stay for when it comes back.

## How it works

The API is `/v0/notifications/endpoints/`. Registering or editing an endpoint asks somebody to prove it is them, and its
secret is shown once. Each delivery is signed in `X-{{ cookiecutter.project_slug.replace("_", "-") }}-Signature` (the slug, not the display
name, since receivers verify by it) and carries an `Idempotency-Key`. A delivery that fails is tried again; an endpoint
that keeps failing is parked. The admin's **Webhooks** shows every endpoint and its deliveries.
{%- if cookiecutter.webhooks == "users" %}

How many endpoints a person may register follows from the features they hold: `WebhookLimits`
(`apps/notifications/models/webhook_limits.py`), which staff tune per feature. See
[features and settings](features.md#effects-what-a-feature-changes).
{%- endif %}

## Receiving one

```python
import hashlib
import hmac


def is_ours(header, body, secret):
    """`header` is the signature header's value, `body` the raw request body."""
    parts = [part.split("=", 1) for part in header.split(",")]
    sent_at = next(value for name, value in parts if name == "t")
    expected = hmac.new(secret.encode(), f"{sent_at}.".encode() + body, hashlib.sha256).hexdigest()
    return any(name == "v1" and hmac.compare_digest(value, expected) for name, value in parts)
```

Check `t` against your own clock too, to refuse a replay.

## Sending a kind by webhook

Name the channel where the kind is declared: `channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.WEBHOOK)`. See
[notifications](notifications.md#adding-a-kind).

## Changing what one carries

Every delivery says which `version` its `data` is in, and each endpoint keeps the version it was registered at until its
owner moves it. So a change to a kind's data is a new version, declared in `apps/notifications/kinds.py` beside the kind,
with a step that turns the new data back into the old:

```python
from isik.django.apps.notifications.versions import webhook_change

webhook_change(
    2,
    note=_("the amount is an object with its currency, and was a number"),
    down={INVOICE_PAID: lambda data, variant: {**data, "amount": data["amount"]["value"]}},
)
```

New endpoints start on version 2. The others get what they always got, and the `/webhooks` page shows their owners what
changed, with a button to move. Adding something to a kind's data breaks nobody, so it needs no new version.

To drop an old version, move its endpoints up in a data migration with `raise_endpoint_versions(2)`, then declare
`retire_webhook_versions(below=2)`.

## Watch out for

- A delivery may arrive twice. A receiver keeps the `Idempotency-Key` and drops one it has seen.
- While a secret is being changed, the header holds two `v1` values. Accept either, as above.
- An endpoint resolving to a private, loopback or link-local address, this deployment's own services included, is
  refused when it's sent to.
