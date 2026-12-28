# Store events

What the stores sent about people's purchases, in the admin's **Store events**: when it came, its type, about whom, and
whether it was handled, is waiting or failed. An event's page shows its attempts, its last error and what the store sent,
with the secrets left out.

The types and the names staff read them by are `RevenueCatEventType` in `apps/billing/revenuecat.py`; one the store has
added since shows as it was sent. `GET /v0/store-events/types/` lists them, for a filter.

## Who sees them

They exist while `{{ cookiecutter.config_prefix }}__BILLING__ENABLED` is on. Being staff isn't enough, since a purchase says who pays
for what:

- `billing:view:store_event` sees them.
- `billing:retry:store_event` retries one that failed. It needs the first, and is audited as `store_event.retried`.

## When one fails

An event whose handling fails is tried again after a minute, then five, then every half hour, 50 times in all, about a
day. Then it is **Failed**, and waits for somebody to press **Retry** once the cause is fixed. The numbers are
`BACKOFF` and `MAX_ATTEMPTS` in `ISIK["DJANGO"]["INBOUND"]` in `settings.py`.

An event for an account nobody has shows **Nobody known**: somebody bought before signing in, or in a test.

## Doing more with an event

`apps/billing/handling.py` is the handler. It runs in the transaction that marks the event handled, so what it writes and
the mark stand or fall together:

```python
@handles(store.name, *store.handled)
def apply_and_tell(inbound):
    event = store.event(inbound.payload)
    applied = apply(event, source=store.name)
    if settings.BILLING_ENABLED:
        tell(inbound, event, store.purchase(inbound.payload), applied=applied)
```

What each event tells the person is `news()` in `apps/billing/notices.py`.

## Watch out for

- An exception in the handler rolls the grant back too. Send anything slow, or anything that may fail, from a task.
- `apps/billing/redaction.py` hides a field by the words in its name. Add yours to `SECRET_WORDS` if the store sends
  something staff shouldn't read.
