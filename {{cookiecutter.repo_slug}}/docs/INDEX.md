# How this project works

A page for each part of it: what it does for people, how it is switched, how to extend it, and what to watch out for.
Only what this project was generated with is here. [README.md](../README.md) starts it; [SETUP.md](../SETUP.md) is the
checklist before launch.

## Working on it

- [Developing](development.md): the conventions, the tests, and what the build refuses
- [Pages and screens](frontend.md): what the web app's pages are made of, and adding one
- [Settings](settings.md): every setting, its default, and which ones staff can change
- [The project's command](command-line.md)
- [Background jobs and scheduled tasks](background-jobs.md)
- [Languages](languages.md): translating, and choosing which are offered
- [Taking a newer template release](upgrading.md)

## Running it

- [TLS and proxies](tls.md)
- [Rate limits](rate-limits.md)
- [File storage](storage.md)
- [Backups](backups.md)
- [Logs, errors and health](observability.md)

## Signing in

- [Sensitive actions and locking sign-in down](sensitive-actions.md)
- [Two-factor authentication](two-factor.md)
{%- if cookiecutter.social_login != "excluded" %}
- [Social login](social-login.md)
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
- [Phone numbers](phone.md)
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
- [Invitations and join links](invitations.md)
{%- endif %}
{%- if cookiecutter.include_mobile %}
- [App sessions](app-sessions.md)
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
- [Signing in to other apps with this one](oauth-provider.md)
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
- [Personal access tokens](personal-access-tokens.md)
{%- endif %}

## Accounts

{% if cookiecutter.profile_photo != "excluded" -%}
- [Profile photos](profile-photos.md)
{% endif -%}
{% if cookiecutter.data_export != "excluded" -%}
- [Downloading your data](data-export.md)
{% endif -%}
{% if cookiecutter.people_export != "excluded" -%}
- [Exporting people](people-export.md) as a spreadsheet
{% endif -%}
{% if cookiecutter.offline != "excluded" -%}
- [Working offline](offline.md): what a device keeps, and adding your own data to it
{% endif -%}
- [Deleting an account](account-deletion.md)
- [Unused accounts](inactive-accounts.md)
- [Minimum age](minimum-age.md): asking for a birth date{% if cookiecutter.include_mobile %}, and the store's word on it{% endif %}
- [Temporary email addresses](temporary-emails.md): refusing them at signup
- [Notifications](notifications.md): the inbox, email and push
- [Activity log](activity-log.md): what happened to an account, and adding a part to it
- [Email that comes back](bounced-email.md): when notices stop going to an address
{%- if cookiecutter.webhooks != "excluded" %}
- [Webhooks](webhooks.md)
{%- endif %}
- [Features and settings](features.md): what people are granted, and what they choose
{%- if cookiecutter.billing != "excluded" %}
- [Billing and entitlements](billing.md)
{%- endif %}
{%- if cookiecutter.include_mobile %}
- [The mobile app](mobile.md)
{%- endif %}

## The admin

- [The admin](admin.md)
- [Permissions](permissions.md)
- [Site settings](site-settings.md)
- [Bulk actions](bulk-actions.md)
{%- if cookiecutter.impersonation != "excluded" %}
- [Acting as a user](impersonation.md)
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
- [Store events](store-events.md)
{%- endif %}

## Content

{% if cookiecutter.__attachments != "excluded" -%}
- [Attachments and the rich text editor](attachments.md)
- [References in a text](references.md)
{% endif -%}
{% if cookiecutter.legal_documents != "excluded" -%}
- [Legal documents](legal-documents.md)
{% endif -%}
- [Cookies, analytics and consent](cookies.md)

## Adding a page

Write `docs/<name>.md` in the same four parts, and add its line above. Short sentences, one real example, and nothing the
code doesn't have.
