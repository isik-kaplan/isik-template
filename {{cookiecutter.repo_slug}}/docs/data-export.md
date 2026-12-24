{%- set impersonation = cookiecutter.impersonation != "excluded" -%}
# Downloading your data

Anybody may ask for a copy of what their account holds, from Profile > Account details on the web{% if cookiecutter.include_mobile %} or
Profile > Download my data in the app{% endif %}. It asks for a fresh proof first. A background job writes the copy, a zip, and
they are told in their inbox and by email when it is ready, with a link to that page. The file itself is never linked:
only they, signed in, can download it. After a few days it is deleted.

Staff holding `users:export:user` can have a copy prepared for somebody else from the admin's person page, for a request
that came some other way. It goes to the person, at their own address. Staff see whether it is ready or failed, and
never what is in it. It is audited as `data_export.requested_by_staff`, naming the staff member.

## Switching it

- `{{ cookiecutter.config_prefix }}__DATA_EXPORT__ENABLED`: `on`, `off` or `site`, `{{ cookiecutter.data_export }}` here by default. Off, people are shown
  nothing and can ask for nothing, but staff can still have a copy prepared. `site` leaves all three to staff: see
  [site settings](site-settings.md).
- `{{ cookiecutter.config_prefix }}__DATA_EXPORT__EVERY_DAYS`: days before the next can be asked for, 1 by default. The person's own and those staff ask
  for count apart, and one that failed doesn't count.
- `{{ cookiecutter.config_prefix }}__DATA_EXPORT__KEEP_DAYS`: days a copy can be downloaded, 7 by default.

## What is in it

A page to read, in the person's language; a JSON file for each kind of data; and the files they uploaded.
`apps/exports/exported.py` says what goes in, model by model. Secrets never do, and nobody else is named: a row about
two people says only what this one did.

## Your own models

Register each model holding something of a person's in `apps/exports/exported.py`:

```python
exported("reports.Report", label=_("Your reports"), fields=["title", "body", "created_at"])
exported("orders.Order", via="basket__owner", label=_("Your orders"), serialize=order)
exported("reports.ReportLock", nothing=True)
```

`via` is the way from a row to its person where the model has no single key to one, and `serialize` answers a row's
dict itself. A model with a key to the user that is not registered fails `check`, so none is forgotten.
`nothing=True` says it holds nothing of theirs.

To add what is no row, such as a letter saying why you keep each thing, override `extra_files()` in
`apps/exports/in_their_language.py`. The mechanism is isik's (`isik.django.apps.exports`).

## Watch out for

- A model with no key to the user, such as one keeping an address as text, is not caught by `check`. Register it with
  `rows=`.
- A build has 20 minutes, set in `celery.py`. One no worker finished is marked failed after 3 hours, by
  the [scheduled task](background-jobs.md) that also deletes the copies whose time is up.
- Deleting an account deletes its copies too.
{%- if impersonation %}
- Support signed in as somebody can neither ask for their data nor download it.
{%- endif %}
- Somebody whose account is deactivated can't sign in to download one, so staff can't have one prepared for them.
