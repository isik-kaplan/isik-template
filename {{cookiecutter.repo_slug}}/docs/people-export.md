# Exporting people

Staff with the permission can take the people they found as a spreadsheet. On the admin's **People** page, **Export**
opens above the list: pick what to put in, see the first rows, and the file is made in the background.

- It holds everybody the filters and the search find, on every page, one row each.
- Where somebody has several of something, such as labels, they share one column or get numbered ones: `Label 1`,
  `Label 1 added by`, `Label 2`. There are as many as the person with the most has, up to 20; the rest share a last
  column.
- Only whoever made a file can download it. They get a notice once it is ready.
- **Exports of people** lists who exported people and when. Those records are never deleted, whatever happens to the file.

## Switching it

- `{{ cookiecutter.config_prefix }}__PEOPLE_EXPORT__ENABLED`: `on`, `off` or `site`, `{{ cookiecutter.people_export }}` here by default. `site` hands it to staff: see
  [site settings](site-settings.md).
- `{{ cookiecutter.config_prefix }}__PEOPLE_EXPORT__KEEP_DAYS`: how long a file is kept, 7 days unless whoever makes it picks something else.
- `{{ cookiecutter.config_prefix }}__PEOPLE_EXPORT__LEAST_DAYS` and `{{ cookiecutter.config_prefix }}__PEOPLE_EXPORT__MOST_DAYS`: the fewest and most days they may pick. An empty `MOST_DAYS`,
  the default, also lets them keep a file for good. Set all three alike and there is nothing to pick.

Nobody but superusers may export until somebody is given `users:export:people`. They also have to see everybody's
account: staff do, and so do holders of `users:manage:user`.

## Adding a column

The columns are in `apps/users/people_export.py`:

```python
Column("nickname", _("Nickname"), group=PERSON),
```

A key is a field, or a path to one: `team__name`. For anything else give `value=`, a function of the account, and name what it
reads in `select_related` or `prefetch_related`, or each row costs a query. `may_see=` asks for a permission to export that
one column. What somebody has several of goes in `RELATED`, whose `main` field takes
the plain name.

## Watch out for

- A file holds personal data, and outlives the account it came from while it is kept. Keep files briefly.
- Passwords, secrets and age checks are left out on purpose.
- A text that a spreadsheet would run as a formula starts with a `'` in the file.
