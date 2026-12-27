# Permissions

`apps/users/permissions.py` declares every permission there is, as `where:action:what` - written into
`auth_permission` on every migrate, and the only thing `has_perm` answers about
(`apps.users.backends.permissions.PermissionsBackend`, which also expands what each one `requires`). A
superuser holds them all; anybody else holds what was granted. Granting follows one rule
(`apps/users/granting.py`): you may hand on only what you hold yourself, and only staff holding
`users:grant:rights` grant anything at all. Groups (`apps.users.models.Group`, the project's own rather than
`auth.Group`) give everybody in them their permissions; putting somebody in one is a grant of what it gives.

Being staff is a rank for reading, not for changing. Staff see the site settings, the scheduled tasks{% if cookiecutter.webhooks == "staff" %}, the
webhook endpoints{% endif %}, the kinds of notification and the announcements. A change takes a permission of its own:
`users:manage:site_settings`, `scheduling:manage:scheduled_task`{% if cookiecutter.webhooks == "staff" %}, `notifications:manage:webhook_endpoint`{% endif %} and
`notifications:manage:notice_policy`. Sending an announcement takes `notifications:send:one_off_notice`, and sending one to
people who turned them off `notifications:force:one_off_notice` too. None of these can be handed to a token.{% if cookiecutter.billing != "excluded" %} Store events are the
exception to reading by rank: they say who pays for what, so staff need `billing:view:store_event` to see them.{% endif %}

## Adding one

Declare it in `apps/users/permissions.py`, then check it by its name:

```python
REPORTS_VIEW_REPORT = PermissionDeclaration(
    "reports:view:report",
    label="See everybody's reports",
    delegatable=False,
)
```

```python
from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MaySeeReports(HoldersOnly):
    permission = Permission.REPORTS_VIEW_REPORT
    message = _("You may not see reports.")
```

`migrate` writes it, and the admin offers it on people's and groups' pages. `StaffReadHoldersChange`
(`apps/users/api/permissions/staff_read_holders_change.py`) is the ready-made rule for "staff read, holders change".

## What a refusal says

A 403 names what would lift it, to staff and to whoever holds a permission already. Everybody else gets the sentence
alone:

```json
{
  "detail": "You cannot change groups.",
  "code": "permission_denied",
  "missing": {"all_of": [{"name": "users:grant:rights", "title": "Change what other people may do"}]}
}
```

`missing` holds `all_of` or `any_of`, one inside the other where a check asks for that, and leaves out what the caller
has. The website says it beside whatever went wrong. A refusal no permission would lift has a code of its own from
`apps/common/api/refusals.py`: `switched_off`, `staff_only`, `superusers_only` or `may_not_grant`.

A check of your own that asks for more than one permission says so in `required`:

```python
from isik.django.permissions import all_of, any_of


class MayCloseReports(SignedInPermission):
    message = _("You may not close reports.")
    required = all_of(Permission.REPORTS_VIEW_REPORT, any_of(Permission.REPORTS_CLOSE, Permission.USERS_MANAGE_USER))

    def allows(self, user, request, view):
        return self.required.held_by(user)
```

The API's documentation pages show each operation's permissions as `x-permissions`, and `x-staff-read` on what staff
read without them. A test fails for a
check that has neither `required` nor a `code`.

## Watch out for

- `delegatable=True` lets a token carry it. Leave it off for anything that reaches other people's data or everybody at
  once.
- The label is what an administrator reads. Say what it lets somebody do.
