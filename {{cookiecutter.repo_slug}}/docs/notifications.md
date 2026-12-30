{%- set billing = cookiecutter.billing != "excluded" -%}
# Notifications

Built on isik's notifications app; every one of its tables is this project's own, in
`apps/notifications/models/`. A kind is declared in `apps/notifications/kinds.py`, and nothing raises a
kind that isn't there (`REQUIRE_DECLARED_KINDS`). Some are written by the database: `@notifies(...)` on a
model compiles to a trigger that inserts the notice in the same transaction as the change, so a raw
`UPDATE` notifies too. Fan-out then turns each notice into deliveries: the inbox (the profile's
Notifications page, and the latest few under the bell), email (`templates/notifications/<kind>/`, in the recipient's language){% if cookiecutter.webhooks != "excluded" %}, [webhooks](webhooks.md){% endif %}
and push, once it has credentials.

People choose what they get on the Notification settings page, except the notices that are mandatory. Staff see every kind and
its rules in the admin's **Notifications**.

The inbox can be narrowed to the unread, to topics (`?topic=`, repeated), to some kinds (`?kind=`, repeated) and to days
(`happened_from`, `happened_until`), which are days in the reader's own time zone. The website shows a button for each
topic there is something of, with how many{% if cookiecutter.include_mobile %}; the app has them in the box beside the days{% endif %}. A kind
of yours is under "Other" until `KINDS` in `apps/notifications/topics.py` names it; a topic of yours needs its words in
`apps/web/src/lib/inboxTopics.ts`{% if cookiecutter.include_mobile %} and `apps/mobile/lib/inboxTopics.ts`{% endif %}.

A kind the website should show with an icon of its own gets one in `NotificationRow.tsx`; any other shows a bell. One
that leads somewhere, like a new token to the list of tokens, gets its link in `apps/web/src/lib/noticeStep.ts`{% if cookiecutter.include_mobile %},
and in the app's `lib/noticeStep.ts` to the screen there{% endif %}.

A notification is something worth telling somebody. Everything that happened to their account, told or not, is in the
[activity log](activity-log.md).

A time in a mail is in the person's own time zone, and names it. The website and the app say which zone their device is
in (`X-Time-Zone`), and the account keeps the last one (`User.time_zone`); with none it is UTC. In a kind of your own,
`written_in(user.time_zone, at)` from `apps/common/time_zones.py` does the same.

## Kinds worth knowing

{% if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" -%}
- **The owner's own:** {% if cookiecutter.personal_access_tokens != "excluded" %}a personal access token made or revoked{% endif %}{% if cookiecutter.personal_access_tokens != "excluded" and cookiecutter.oauth_provider != "excluded" %}, {% endif %}{% if cookiecutter.oauth_provider != "excluded" %}an application approved or withdrawn{% endif %}.
{% endif -%}
- **Signed out by the sign-in ladder:** one notice per person shut out, by inbox and email.
- **Account changes:** allauth mails these itself; `account_changed` copies them into the inbox, which
  somebody may turn off on the Notification settings page. Security notices can't be turned off.
{%- if billing %}
- **Purchases:** `subscription_changed` when a payment fails, a subscription or a free trial ends or a purchase is
  refunded; `subscription_updated` when a plan starts, changes or is cancelled; `trial_ending` the day before a free
  trial turns into a paid plan; and `subscription_renewed`, off unless somebody turns it on. All may be turned off, and
  staff may change what each starts as.
{%- endif %}
- **allauth's mail is recorded, not queued:** a reset link has to go out at once, so the account adapter
  sends it and `record_email` writes it to the ledger afterwards, keyed by its task so its
  retries are attempts at one delivery. Nothing of the message is kept. A mail allauth adds later has
  no kind in `RECORDED_MAIL` and goes out unrecorded; a test fails until it gets one.
- **Staff can decide one person's notification for them:** `force_subscription(user, kind, enabled=...,
  source=STAFF, reason=...)` locks it on or off; the person sees it locked, and why, and is told by the
  mandatory `notification_settings_forced`. `release_subscription(...)` gives them their own choice back.

- **Staff can change who gets a kind**, on the channels its declaration names in `admin_may_set`: always, on unless
  turned off, off unless turned on, or never. The kind's page in the admin does it, for holders of
  `notifications:manage:notice_policy`. A deploy keeps their choice; "Back to the default" undoes it.

Email skips an address [mail comes back from](bounced-email.md).

## Push

**To phones**, push goes straight to APNs and FCM over HTTP/2, with no SDK or middleman: set
`{{ cookiecutter.config_prefix }}__PUSH__*` ([settings](settings.md#push)) and push is on for every kind sent on it. Each of a
person's phones is a `Device`, which the app registers at `/v0/notifications/devices/` with the phone's own
token at every start and forgets at logout; a token Apple or Google says is dead turns its device off. A
push says the kind's label and message; a kind declared `PRIVATE_PUSH` says its label alone, so what somebody typed
stays off lock screens. Every push sets the app's badge to the unread inbox count.

**To browsers**, push is the same channel: set `{{ cookiecutter.config_prefix }}__PUSH__WEB__VAPID_KEY` and the
profile's notifications page offers to turn this browser's notifications on. The browser subscribes with the key's
public half (`/v0/notifications/devices/web-push-key/`) and registers its subscription as a `Device`;
`{{ cookiecutter.project_slug }}-frontend/apps/web/public/push-sw.js` shows each push and opens the inbox when it's clicked. Signing out forgets this
browser.

## Adding a kind

Declare it in `apps/notifications/kinds.py`:

```python
REPORT_READY = declare_kind(
    "report_ready",
    audience=Field("user"),
    channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Reports being ready"),
    description=_("When a report you asked for is ready."),
    message=_('Your report "%(name)s" is ready.'),
)
```

Write its mail in `templates/notifications/report_ready/`: `subject.txt`, `body.txt` and `body.mjml`. Then raise it where
it happens, and run `migrate`, which gives the kind its row:

```python
raise_notice(REPORT_READY, snapshot={"user": str(report.owner_id), "name": report.name})
```

To let staff change who gets it, add the channels they may change it on:

```python
    admin_may_set=staff_may_set(Channel.INBOX, Channel.EMAIL, Channel.PUSH),
```

`staff_may_set` allows every policy; name the policies yourself to allow fewer:
`admin_may_set={Channel.EMAIL: [Policy.DEFAULT_ON, Policy.DEFAULT_OFF]}`. Leave it out and nobody can change the kind.

The label, description and message are rendered in the request's language. `/v0/notifications/kinds/` lists every kind
with what the caller gets of it and whether they may change it, and every inbox item carries its sentence, so a client
needs no text of its own for either.

## Saying something once

Staff holding `notifications:send:one_off_notice` write an announcement in the admin's **Announcements**: a title, a
message, the channels, and who gets it, by the same filters as the list of people. It is saved as a draft and says how
many people it is for; sending it asks for a fresh proof of who is acting and can't be undone. The scheduled task
`send_one_off_notices` writes it to 100 people a minute (`AT_ONCE` in `apps/notifications/tasks.py`), each of them once.
Somebody who joins after it was sent doesn't get it, nor does an account that is closed or whose address nobody
confirmed.

An announcement leaves out whoever turned announcements off. Marketing is a kind of its own, off until somebody turns it
on, and can never be forced. Reaching people who turned announcements off takes `notifications:force:one_off_notice`
too: keep it for what somebody has to know. It is sent as written, in one language.

Code says the same with `apps/notifications/one_off.py`:

```python
announce("Down on Sunday", "From 8 to 9.", channels=["inbox", "email"], audience={"groups": [str(editors.pk)]})
```

`audience` takes the list's filters, each with its values, and none is everybody. A filter there isn't is refused rather
than ignored, which would mean everybody. For something said the first time it happens to a person, name it:

```python
tell_once(user, "first-report", "Your first report", "Here is how to share it.", channels=["inbox"])
```

A second call with the same name for the same person sends nothing.

## Watch out for

- The snapshot is what the notice says forever. Put in it what the text needs, not a row to look up later.
- `Policy.MANDATORY` can't be turned off. Keep it for security and for what somebody must know.
- Don't let staff change a kind whose description says it can't be turned off; a test refuses it. Never allow
  `Policy.MANDATORY` for marketing: people must be able to refuse it.
- Fan-out, the reaper (retries due, stranded deliveries) and pruning are [scheduled tasks](background-jobs.md) of
  isik's; `apps/scheduling/declarations.py` changes any. With no `scheduler` running, nothing is sent.
