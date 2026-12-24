{%- set billing = cookiecutter.billing != "excluded" -%}
{%- set gone = ["addresses", "factors", "sessions"] -%}
{%- if cookiecutter.social_login != "excluded" %}{% set _ = gone.append("social accounts") %}{% endif -%}
{%- if cookiecutter.personal_access_tokens != "excluded" %}{% set _ = gone.append("tokens") %}{% endif -%}
{%- if cookiecutter.oauth_provider != "excluded" %}{% set _ = gone.append("applications") %}{% endif -%}
{%- if cookiecutter.webhooks == "users" %}{% set _ = gone.append("webhook endpoints") %}{% endif -%}
{%- if cookiecutter.profile_photo != "excluded" %}{% set _ = gone.append("photo") %}{% endif -%}
# Deleting an account

Anybody may delete their own account, superusers included, from Profile > Account details on the web{% if cookiecutter.include_mobile %} or
Profile > Delete account in the app{% endif %}. It asks for a fresh proof first. Asking signs them out everywhere at once
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
and revokes {% if cookiecutter.personal_access_tokens != "excluded" %}their personal access tokens{% endif %}{% if cookiecutter.personal_access_tokens != "excluded" and cookiecutter.oauth_provider != "excluded" %} and {% endif %}{% if cookiecutter.oauth_provider != "excluded" %}every application's tokens{% endif %}
{%- endif %}; the account itself is deleted
`{{ cookiecutter.config_prefix }}__ACCOUNTS__DELETION_AFTER_DAYS` (14) days later, and signing back in before then cancels
it. A mail tells them of each.

Staff holding `users:delete:user` (superusers hold it) delete somebody else's account from the admin's person
page, after a fresh proof. That is immediate, with no grace period: nobody is there to change their mind by
signing in. Nobody deletes their own account this way, and only a superuser deletes a superuser's. It is
audited as `accounts.deleted_by_staff`, naming the staff member.

However an account is deleted, one mail goes to the address it had, in its language, once the deletion has committed:
that it is done, on which date, and that signing in to it again is not possible{% if billing %}, and that the store keeps charging if a
subscription was still renewing{% endif %}. No record of it is kept, since that would hold the address just erased.

## Switching it

`{{ cookiecutter.config_prefix }}__ACCOUNTS__SELF_DELETION=false` stops people deleting their own: the web{% if cookiecutter.include_mobile %} and
the app hide{% else %} hides{% endif %} it and the API refuses it with a 403. Set to `site`, it and the days are staff's to change in the
admin's [site settings](site-settings.md).

`{{ cookiecutter.config_prefix }}__ACCOUNTS__DELETION` says what deleting does, `{{ cookiecutter.account_deletion }}` here by default:

- `erase`: the account goes, with everything of theirs and the history of all of it.
- `anonymize`: the account stays, inactive and nameless, so what it did stays attributed to it. Its {{ gone | join(", ") }} and
  devices go, and the personal fields are cleared in its history too.

## Your own models

Which rows go and which stay is `apps/users/erasures.py`. A model whose key to the user cascades is erased with the
account and needs nothing. Name it there to say what anonymizing does to it:

```python
erasure("reports.Report", delete=True)
erasure("orders.Order", anonymize={"delivery_name": "", "delivery_address": ""})
```

A model with a key to the user model that neither cascades nor is registered there fails `check`.

Both modes are isik's (`isik.django.apps.accounts`), sending that last mail first (`apps/users/deletion_backends.py`).
For a mode of your own, any class with `delete(user)`, set `ISIK["DJANGO"]["ACCOUNTS"]["DELETION_BACKEND"]` in
`settings.py`.

## Watch out for

- Due accounts are deleted hourly, by a [scheduled task](background-jobs.md); `manage.py delete_due_accounts` does it at
  once.
- A model holding personal data under a key that cascades is kept, untouched, by `anonymize`. Register it.
- Accounts nobody uses can go on their own: see [unused accounts](inactive-accounts.md).
