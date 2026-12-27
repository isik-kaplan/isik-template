# Site settings

What staff change for the whole site without a restart, on the admin's **Settings** page.

- **Who may sign in** (everyone, staff, superusers): see [sensitive actions](sensitive-actions.md).
- **Who may sign up**: anybody, {% if cookiecutter.invitations != "excluded" %}[only the invited](invitations.md), {% endif %}or nobody.
- Whatever the environment hands over by saying `site`.

Staff read the page. Changing it takes `users:manage:site_settings` and a fresh proof, and the history says who changed
what.

## The environment or the admin

Some settings take `site` as their value. The admin then decides, and any setting that belongs with them goes along: the
number of days with the switch, say. Any other value fixes them, and the admin shows it greyed out, as set in the server
configuration. [settings.md](settings.md) marks these with **staff**:

- `{{ cookiecutter.config_prefix }}__MFA__REQUIRED`, with `{{ cookiecutter.config_prefix }}__MFA__REQUIRED_FROM`{% if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %} and `{{ cookiecutter.config_prefix }}__MFA__PAUSE_TOKENS`{% endif %}:
  [two-factor](two-factor.md)
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__SELF_DELETION`, with `{{ cookiecutter.config_prefix }}__ACCOUNTS__DELETION_AFTER_DAYS`:
  [deleting an account](account-deletion.md)
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__INACTIVE__DELETE`, with its days: [unused accounts](inactive-accounts.md)
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__MINIMUM_AGE` and `{{ cookiecutter.config_prefix }}__ACCOUNTS__STORE_AGE_CHECK`: [minimum age](minimum-age.md)
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__APP_SESSION_DAYS`{% if cookiecutter.include_mobile %}: [app sessions](app-sessions.md){% endif %}
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__REFUSE_TEMPORARY_EMAILS`: [temporary email addresses](temporary-emails.md)
- `{{ cookiecutter.config_prefix }}__EMAIL__UNCLEAR_BOUNCES`: [email that comes back](bounced-email.md)
{%- if cookiecutter.profile_photo != "excluded" %}
- `{{ cookiecutter.config_prefix }}__ACCOUNTS__PROFILE_PHOTO`: [profile photos](profile-photos.md)
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
- `{{ cookiecutter.config_prefix }}__DATA_EXPORT__ENABLED`, with its days: [downloading your data](data-export.md)
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
- `{{ cookiecutter.config_prefix }}__PEOPLE_EXPORT__ENABLED`: [exporting people](people-export.md)
{%- endif %}
- `{{ cookiecutter.config_prefix }}__LANGUAGES__OFFERED`: [languages](languages.md)
{%- if cookiecutter.offline != "excluded" %}
- `{{ cookiecutter.config_prefix }}__OFFLINE__ENABLED`, with its days: [working offline](offline.md)
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
- `{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__MODE`: [signing in to other apps](oauth-provider.md)
{%- endif %}

## Adding one

Say, whether people may leave comments. Read it per request through a function, so staff's choice holds at once:

```python
# apps/users/site_decides.py
def comments():
    """COMMENTS__ENABLED: whether people may comment."""
    return _site().comments if settings.COMMENTS == SITE else settings.COMMENTS
```

1. `{{ cookiecutter.project_slug }}/{{ cookiecutter.project_slug }}/config.py`: `"COMMENTS": {"ENABLED": string(missing_default="on")}`,
   and its comment in `.env.example`.
2. `{{ cookiecutter.project_slug }}/{{ cookiecutter.project_slug }}/settings.py`:
   `COMMENTS = on_off_or_site("COMMENTS__ENABLED", config.COMMENTS.ENABLED)`.
3. A `comments` field on `SiteSettings` (`apps/users/models/site_settings.py`), and its migration.
4. The function above, and a line for it in `fixed()` below it.
5. `comments` in `apps/users/api/serializers/site_settings.py` and `fixed_settings.py`, then in the admin's form,
   `apps/web/src/components/app-admin/SiteSwitchesForm.tsx`.
6. `python scripts/settings_doc.py write`.

## Watch out for

- Use the function, never `settings.COMMENTS`: under `site` that is the word `site`, which is true.
- Each process may answer with the old value for up to five seconds after a change.
- What staff chose is kept when the environment takes a setting back, and counts again if it is handed over again.
