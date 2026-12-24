# Logs, errors and health

The backend logs through a closed vocabulary in `{{ cookiecutter.project_slug }}/apps/common/logging/`, never through
`logging.getLogger` (ruff's `TID251` refuses it). A log line is a call that cannot be made wrongly:

```python
from apps.common.logging import PERMISSION_REFUSED, log

log(PERMISSION_REFUSED, permission="not_authenticated")
```

- **The event must be declared** in `apps/common/logging/events.py`. `log()` refuses anything else, so a
  new line is a reviewed line in that file rather than a string invented at the call site.
- **The fields it declares are required.** A missing one is a `TypeError` naming it.
- **Who and where are not passed.** `ambient()` reads them from the pghistory context the request (or
  Celery task) already opened, so a log line and the history rows it wrote cannot disagree about who
  acted. `code` (the calling module) is added too.
- `note=` is free text for a person, and nothing should be knowable only from it.

To add an event, declare it beside its neighbours and export it from `apps/common/logging/__init__.py`:

```python
# A noun and a past-tense verb, dotted, lowercase: the name is what every query searches by.
# Severity is fixed here, not chosen per call site.
MFA_ENABLED = declare("mfa.enabled", logging.INFO, ("user", "method"))
```

Anything that moves control of an account (a password changed or reset, the primary address changed)
is declared with `audited=True` and written with `audit()` instead. It goes to the
`{{ cookiecutter.project_slug }}.audit` logger, which has its own handler and does not propagate, so turning
the main logger down during an incident never silences it. `log()` refuses an audited event and
`audit()` refuses an ordinary one. In tests, the `logged` and `audited` fixtures (root `conftest.py`)
collect what each call wrote as plain dicts.

`LOGGING__FORMAT` picks `console` (one aligned line) or `json` (one object per line, for a collector).
`RequestLogMiddleware` writes a `request` line for every non-2xx or slow request (`LOGGING__REQUESTS`,
`LOGGING__SLOW_REQUEST_MS`). What it says about the request is deny-by-default: a body or query value is
only written when its name is in `LOGGABLE` (`apps/common/logging/redaction.py`), everything else shows
up as `[redacted]`, and headers are an allowlist of their own, so `Authorization`, `Cookie` and
`X-CSRFToken` never pass.

### Secrets in addresses

A path can hold a secret, such as a token somebody was mailed. So no address is written as it was asked for, by the
formatters (`apps/common/logging/formatters.py`, the last step before a line) or to Sentry. `apps/common/logging/addresses.py`
decides, for a field, a sentence or an exception's message alike:

- **A path a route serves is shown as its route**: `/v0/users/{pk}/`. Nobody registers a route for this, and a test walks
  them all.
- **A row's id stays**, so a line says which row, but only for a parameter called `pk` or `id` that holds a number or a
  UUID. Name a parameter that carries a secret anything else.
- **A path no route serves keeps the words routes use**. The rest is `{hidden}`, or the word it was nearly: a link to
  `/v0/usres/me/` is written `/v0/{users?}/me/`. The `Referer` beside it says which site it came from.
- **Queries, fragments and passwords in a URL go**. Another site's address keeps its host.

The worker's lines go through the same formatters. uWSGI's own line for each request says its method, status, time
and request id, and no address.

What this can't see:

- A secret that is in no address. Never put one in a message or a `note`.
- The line uWSGI writes when it kills a request after 30 seconds (`HARAKIRI`), and the ones nginx writes to its error log.
  Both hold the whole address, so keep those logs as you would a password. nginx's access log has an address's first word
  alone.
- The history: its context rows hold the path as it was asked for.

One request id reaches everything: nginx sets `X-Request-ID` (its own `$request_id`, never the client's) and
logs it, the request line and every history row carry it, Sentry tags events with it, and the response hands it
back so somebody on an error page can quote it. History rows and Sentry's release also name the build: the
image's `BUILD` build argument, the commit CI built it from (`dev` when unset).

## Errors and traces

Sentry, or anything that speaks its protocol such as GlitchTip, is off until it has a DSN:

- `{{ cookiecutter.config_prefix }}__SENTRY__DSN`: the backend and the worker.
- `{{ cookiecutter.config_prefix }}_SERVER__SENTRY__DSN`: the web app's server.
- `NEXT_PUBLIC_SENTRY_DSN`: the browser. Read when the image is built, so changing it is a rebuild. Its events go
  through the site's own `/monitoring`, so an ad blocker doesn't drop them.
{%- if cookiecutter.include_mobile %}
- `EXPO_PUBLIC_SENTRY_DSN`: the mobile app, read when it is built.
{%- endif %}

`{{ cookiecutter.config_prefix }}__SENTRY__TRACES_SAMPLE_RATE` is one rate for them all, so a trace is kept on every side or none.{% if cookiecutter.include_mobile %}
The app's is `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`: set the same.{% endif %} With `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and
`SENTRY_PROJECT` the web build uploads its source maps, so a browser's error names the source.

The backend starts Sentry with `start_sentry` (`apps/common/logging/scrub.py`), which takes any option `sentry_sdk.init`
does. It scrubs on the transport, after every hook, so a `before_send` or an integration you add can't switch it off.
Calling `sentry_sdk.init` yourself would. What leaves it, in an error and a trace alike:

- The exception, its stack with the source lines, the release, the route, the status and the request id.
- The request by the rule the logs follow: names, and values only for `LOGGABLE`. No cookies, and no user unless you set one.
- SQL without its values, a Redis command without its key, a task's name without its arguments.
- **No local variables.** They are what makes an error quickest to read, but any of them may hold a token, and a list of
  names to leave out misses the next one. Find the request's line by its id instead, or log what you need with `log()`.
- No attachments, and log lines only as the breadcrumbs before an error.

A report that can't be scrubbed isn't sent, and a `sentry_report.dropped` line says so.

## Health

`bin/{{ cookiecutter.repo_slug }} status` shows every container and whether it is healthy. The backend answers at
`/health/`, the worker answers a ping through the broker, the scheduler has ticked in the last two minutes, and `backup`
has a backup from the last 26 hours.

## Following one request

Every response names its request in the `X-Request-ID` header. Search the logs for that id: nginx's access log has it as
`req=`, the backend's line has it, Sentry tags the event with it, and the history rows it wrote carry it.

## Watch out for

- An audit line is a record of who did what. Send the `{{ cookiecutter.project_slug }}.audit` logger somewhere it is kept.
- Use `json` for anything that collects logs: `{{ cookiecutter.config_prefix }}__LOGGING__FORMAT=json`.
