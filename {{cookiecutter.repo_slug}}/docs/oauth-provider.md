# Signing in to other apps with this one

Other websites and tools can offer "Sign in with {{ cookiecutter.project_name }}", and act on the API for the people who let them.

## Switching it on

`{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__MODE`: `off`, `approval` (a superuser approves each app), `auto`, or `site`
for staff to choose. Any but `off` needs `{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__SIGNING_KEY`. [SETUP.md](../SETUP.md#other-apps-signing-in-with-this-one)
has the steps.

## How it works

`apps/oauth_provider` makes this project an OAuth 2.0 / OpenID Connect provider through
django-oauth-toolkit, served at `auth.<domain>/o/` and switched by `OAUTH_PROVIDER__MODE` (off,
approval, auto or site). Its tables exist whatever the mode, and while it is off every one
of its routes answers 404. Two flows are offered: the authorization code flow with PKCE, for a website
or an app that can open a browser and be sent back, and the device code flow (RFC 8628), for a command
line that can only show a code. DOT's dynamic client registration, introspection and its own unstyled
pages are not routed: `apps/oauth_provider/urls.py` names every route DOT ships as served or not, and a DOT
upgrade that adds or drops one fails startup (`oauth_provider.E002`/`E003`) until somebody decides. DOT's consent screen redirects to `/auth/oauth/authorize`, the frontend's page,
which posts the answer straight back. That page asks the API who the `client_id` belongs to
(`/v0/consent-applications/<client_id>/`) and shows nothing its own address claims, since anybody can write a link to it. A signed-out person goes through the ordinary sign-in first, and
`next` lets sign-in return to that one authorize endpoint and nowhere else off-site.

A device posts its client id to `auth.<domain>/o/device-authorization/`, shows the person the code and
the link it is handed (the frontend's `/device`), and polls `/o/token/`. Whoever enters the code there
decides for their own account, and the device's next poll gets one token: the code is spent by it,
and is the client's that asked for it alone (`apps/oauth_provider/device_codes.py` - DOT would mint a
token for an authorized code every time it was presented, to any client). A device application is
registered as public, with no redirect URIs: it keeps no secret and is sent back nowhere.

Anybody signed in registers an app at `/applications` - DOT's own `Application`, swapped for
`apps.oauth_provider.models.Application`, which carries its review state and the scopes it asks for.
In approval mode it waits for a superuser (the admin's App approvals) before it signs anybody in; in auto
mode it is approved for what it asks the moment it is registered. A superuser can withdraw one, its
owner can switch it off, and either takes every token it holds down with it; the other superusers are told
(`application_taken_down`, which they may mute). The profile's Apps tab
lists the apps a person let in, with a way to shut each one out (revoking its refresh tokens too).
Those moves are `apps/oauth_provider/services.py`'s alone: triggers refuse an approval, or an approved
scope, written from anywhere else - a shell, a stray `update()` - and check constraints
keep DOT's own columns from skipping the consent question or naming a grant this project does not
serve. Expired
tokens and spent grants are deleted daily (beat, `manage.py clear_expired_tokens`).

Beyond signing somebody in, an app can ask to act for them on the API. Its scopes are this project's
permissions (`apps/users/permissions.py`, the `where:action:what` names), and only the delegatable
ones: a superuser approves which an app may ask for, each person chooses on the consent page, and a
token can only ever use what both its person holds and they let it have - a superuser's token holds no
more than it was let have either. The API takes a token only on the actions a viewset names in
`token_actions`, so a new endpoint is closed to apps until somebody decides otherwise.

{% if cookiecutter.include_mobile -%}
## In the mobile app

The app's profile has the same lists, while `applications_on` in `users/me` says the provider is on: the apps a person
let in, the ones they registered (register, change, a new secret, switch off and on, delete), and **Connect a device**,
where a device's code is typed. The API is the web's own, with the same checks. The code is never read from a link, so
nobody can send a person straight to a question about a device that isn't theirs. Approving apps stays in the web admin.

Consent for the browser flow stays in the browser, on purpose, even for somebody signed in to the app. The authorize
endpoint answers to the browser's session, and the app holds a token instead, so answering from the app would need a
second way to say yes. The code also has to go back to the browser that asked: the address bar shows who is asking, and
the app has none. Don't add `/auth/oauth` or `/device` to the links the app opens (`LINKED_PATHS`).

{% endif -%}
## Opening an endpoint to apps

Name the actions a token may use on the viewset. Everything else on it stays closed to tokens:

```python
class ReportViewSet(BaseModelViewSet):
    model = Report
    endpoint = "reports"
    token_actions = frozenset({"list", "retrieve"})
```

What the token may see is still the permission classes' to decide, and only a permission declared `delegatable=True`
can be given to one: see [permissions](permissions.md).

{% if cookiecutter.personal_access_tokens != "excluded" %}Its tokens look like a [personal access token](personal-access-tokens.md#what-a-token-looks-like), with `oat` for an
access token, `ort` for a refresh token and `ocs` for a client secret in place of `pat`.{% else %}Its tokens start with the project's name, what sort they are and a version: `{{ cookiecutter.project_slug.replace('_', '') }}_oat_v1_...` is an access token, `ort` a
refresh token and `ocs` a client secret. `{{ cookiecutter.config_prefix }}__TOKENS__PREFIX` sets the first part.{% endif %}

## Watch out for

- Turning it off stops every app at once and keeps what is registered.
- A new signing key makes every id_token signed with the old one unverifiable.
