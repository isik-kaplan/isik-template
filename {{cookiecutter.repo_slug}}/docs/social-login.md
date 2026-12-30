# Social login

People sign up and in with Google, GitHub, Apple or any other provider allauth ships, or with a company's own identity
provider over OpenID Connect. They connect and disconnect providers on the profile's Connections tab.

## Switching it

`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED`, {{ "on" if cookiecutter.social_login == "on" else "off" }} by default, and
`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS`, the providers offered. Each needs its credentials:

```
{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS=google,openid_connect:corp
{{ cookiecutter.config_prefix }}__OAUTH__GOOGLE__CLIENT_ID=...
{{ cookiecutter.config_prefix }}__OAUTH__GOOGLE__CLIENT_SECRET=...
{{ cookiecutter.config_prefix }}__OAUTH__CORP__CLIENT_ID=...
{{ cookiecutter.config_prefix }}__OAUTH__CORP__CLIENT_SECRET=...
{{ cookiecutter.config_prefix }}__OAUTH__CORP__SERVER_URL=https://id.example.com
{{ cookiecutter.config_prefix }}__OAUTH__CORP__NAME=Example
```

[SETUP.md](../SETUP.md#5-social-login-providers) has the redirect address to register with each. The rest is in
[settings](settings.md#social_login): `ONLY` turns passwords off, `ADMIN_ONLY` keeps a provider's button to the admin's
sign-in page, and `ICONS` gives a button its picture.
{%- if cookiecutter.include_mobile %}

The app shows native buttons for Google and Apple, and no others. What its build needs is in
[the mobile app](mobile.md).
{%- endif %}

## A button's picture

Google, Apple, GitHub, Microsoft, Facebook, Slack, X and LinkedIn have theirs, in
`apps/web/src/components/app-auth/icons/brands.tsx`. For another, name a file or a URL:

```
{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ICONS=corp=/icons/corp.svg
```

`/icons/corp.svg` is a file in `{{ cookiecutter.project_slug }}-frontend/apps/web/public/`.

## Watch out for

- A provider whose address matches an existing account doesn't sign in to it. The person signs in their usual way and
  connects it, so nobody takes an account over by an address.
- An address the provider hasn't confirmed is confirmed by mail before its person can sign in. Before offering a new
  provider, check whether its word can be trusted: some never say, and allauth believes them all the same.
- With `ONLY` on, a superuser still signs in to the admin with a password, so an outage at the provider locks nobody
  out for good.
- A first sign-in lands on a page asking for the names this project wants{% if cookiecutter.legal_documents != "excluded" %} and showing the legal documents{% endif %}.
- Signing in again at a provider proves who somebody is only where it reports when it last asked them: see
  [sensitive actions](sensitive-actions.md).
