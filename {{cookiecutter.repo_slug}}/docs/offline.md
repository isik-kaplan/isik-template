# Working offline

A person's device can keep a copy of their own data and work from it without internet. What they change waits on the
device and is sent when it is back online.

Two things are kept: their inbox, where an item can be marked read, and their profile, where they can change their
names. In the admin, staff's changes of somebody's labels{% if cookiecutter.legal_documents != "excluded" %} and of a legal document's draft{% endif %} wait too, without a copy of
whom or what they change. Everything else needs internet: email, password, two-factor, permissions, publishing, sending
and deleting.

## Switching it

- `{{ cookiecutter.config_prefix }}__OFFLINE__ENABLED`: `on`, `off` or `site`, `{{ cookiecutter.offline }}` here by default. Off, a device is sent nothing and
  can send nothing. `site` leaves both to staff: see [site settings](site-settings.md).
- `{{ cookiecutter.config_prefix }}__OFFLINE__DAYS`: days a device keeps its copy without coming back, 30 by default and 90 at most.

`/v0/users/me/` says both as `offline_days`: a number, or null while it is off.

## How it works

The database logs each change to a row a device may hold. `/v0/sync/changes` answers what changed since a device last
asked, and `/v0/sync/push` takes what was changed offline, each through the model's own view with its permissions and
validation. A change made against an old version is refused with 412 and the row as it is now, so the device can settle
it field by field.

Each person gets their own rows and nobody else's, staff included.
{%- if cookiecutter.impersonation != "excluded" %} Support signed in as somebody gets nothing: the copy would
stay on support's device.{% endif %}

## On the device

- `/offline` shows the copy and every change waiting, each with a way to cancel it. The website opens it by itself when
  a page can't be reached; the top bar links to it while something waits.
- When a row was changed somewhere else too, that page asks which version to keep. One the server refused stays there
  with the reason, to try again or discard.
- Signing out deletes the copy, after asking when something still waits. The site and the admin keep one each: signing out
  of either deletes both, except that the other one keeps what still waits in it until its person is back.
- A copy nobody came back to for the days above is deleted the next time the site opens in that browser.
- Waiting changes are stored unencrypted in the browser until they are sent, as is the copy. People can turn it off for
  themselves under Cookies and Storage.

{% if cookiecutter.include_mobile -%}
## In the mobile app

The app keeps one copy, for the person signed in, and never shows it to anybody else. A name changed on two devices is
asked about; if both chose the same, nothing is asked. See [the mobile app](mobile.md#without-internet).

{% endif -%}
## Your own models

Say a person's notes should work offline:

```python
from isik.django.apps.sync.declarations import syncs


@syncs("notes", scope="owner")
class Note(BaseModel):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    text = models.TextField()
```

`scope` is the key to the person whose row it is. Then:

1. Its serializer lists `id` and `owner`, nests nothing, and starts from `ClientPrimaryKeyMixin`
   (`isik.django.apps.sync.drf`), so a device can make a note's id itself. Take the owner from the request, never from
   what was sent: `owner` is read-only.
2. Its viewset shows only `Note.objects.filter(owner=self.request.user)`.
3. Run `makemigrations`: the logging is a database trigger.
4. Generate the API client again (`scripts/pre-commit/openapi_check.sh --write`). Its schema tells the apps
   the new table's columns.
5. In the frontend's `packages/api/src/offline.ts`, add the table to `DeviceTables` under the same name.
6. Give its changes a line of their own in `changeTitle` and `fieldLabel` (`src/lib/offlineChanges.ts`).

A component then reads and writes it through the copy, with internet or without:

```tsx
const { copy } = useOffline()
const { data: notes = [] } = useLiveQuery(copy, (held) => held.query('notes', { index: ['created_at'] }), [])
await copy?.update('notes', id, { text })
```

`check` refuses a declaration that can't work, and says why.

### Changes staff make

Staff may change one row of thousands, which no device should hold. Name the model in `StaffEdits` and `QUEUED`, in the same
`offline.ts`, and save through `useStaffEdit` as `ManageUserForm` does: it sends the change at once, and leaves it on the
device when nothing answers. Only a change of an existing row can wait. Say only what was changed, as a clash is judged by
those fields, and keep anything that asks for a fresh proof of who is acting out of it.

## Watch out for

- Never sync rows a person only sees because they are staff. The copy would leave with their laptop.
- Changes are logged even while this is off, and pruned daily a day after the longest a device may stay away. A device
  gone longer fetches everything again, and what waited on it is still sent.
- A transaction left open holds everybody's changes back. One open for over a minute is logged as a warning.
- An inbox item's words are sent in the language of the request, so a device asks for the inbox again after its person
  changes language.
