# Unused accounts

Accounts nobody has used for a long time can be deleted on their own. The person is warned by mail first, and using the
account in any way before the day it names keeps it.

## Switching it

- `{{ cookiecutter.config_prefix }}__ACCOUNTS__INACTIVE__DELETE`: `on`, `off` or `site`, `{{ cookiecutter.delete_inactive_accounts }}` here by default.
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__INACTIVE__AFTER_DAYS`: days unused, 730 unless set.
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__INACTIVE__WARNING_DAYS`: days between the warning and the deletion, 30 unless set.

`site` hands all three to staff: see [site settings](site-settings.md).

## How it works

`apps/users/last_use.py` keeps the last day each account was used, however it was: a page opened{% if cookiecutter.include_mobile %}, the app{% endif %}{% if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}, a token's call{% endif %}. The daily
task `sweep_inactive_accounts` warns whoever is due, and deletes whoever was warned the full time ago and hasn't been
back. What deleting does is the same as when somebody asks: see [deleting an account](account-deletion.md).

Never deleted this way: staff and superusers, a deactivated account{% if cookiecutter.billing != "excluded" %}, and anybody with a store subscription they have paid
for{% endif %}.

## Keeping more accounts

Who counts is `_unused_since()` in `apps/users/inactive_accounts.py`. Leave out whoever shouldn't lose theirs:

```python
    people = User.objects.filter(
        last_used_on__lte=day, is_active=True, is_staff=False, is_superuser=False, deletes_at__isnull=True
    ).exclude(orders__status="open")
```

## Watch out for

- Nobody is deleted whose warning was never sent, or [came back](bounced-email.md). With mail broken, nothing is deleted.
- Turning it off forgets the warnings, so turning it on again warns everybody afresh.
- The scheduled task can be paused by staff, which pauses both the warnings and the deletions.
