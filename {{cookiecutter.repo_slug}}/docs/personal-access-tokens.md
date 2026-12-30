# Personal access tokens

The profile's Tokens tab makes a token for somebody's own scripts - `Authorization: Bearer {{ cookiecutter.project_slug.replace('_', '') }}_pat_v1_...`
calls the API as them, with no app and no browser involved. It acts the same way an app's token does:
only on `token_actions`, only with the scopes it was given (the delegatable permissions its owner
holds), and never with more than its owner holds when it is used. It lasts 7, 30, 90 or 365 days, to a day
they pick, or as long as their limit allows: the form says how long that is. Making or deleting one asks the person to prove it is them, the token is shown once, and only
its SHA-256 is stored (`apps/users/personal_access_tokens.py`); a token of somebody deactivated or
shut out by the sign-in ladder is refused.

`{{ cookiecutter.config_prefix }}__PERSONAL_ACCESS_TOKENS__ENABLED` switches them; off, none is made, listed or accepted -
a token made earlier stops working until they are switched back on - and the profile hides them. The tables
stay, so switching is a restart.

## Using one

```
curl -H "Authorization: Bearer {{ cookiecutter.project_slug.replace('_', '') }}_pat_v1_..." https://api.{{ cookiecutter.domain }}/v0/users/
```

An endpoint takes no token until it says so. Name the actions that do on the viewset:

```python
class ReportViewSet(BaseModelViewSet):
    model = Report
    endpoint = "reports"
    token_actions = frozenset({"list", "retrieve"})
```

## What a token looks like

`{{ cookiecutter.project_slug.replace('_', '') }}_pat_v1_...` says whose it is, what sort it is and which version of it, so a leaked one can be recognised, by
a secret scanner too. `{{ cookiecutter.config_prefix }}__TOKENS__PREFIX` sets the first part, in lowercase letters and digits. `v1` is `VERSION` in
`apps/common/issued_tokens.py`: raise it when what follows it changes. Tokens made under another prefix, or before there
was one (`pat_...`), keep working.

## Staff

The admin's **Tokens** lists everybody's, with their owner, scopes and last use, never the token. Staff read it;
`users:manage:user` revokes one, or several at once. Staff can cap how long one person's new tokens last by forcing
their `token_lifetime_days` setting: see [features and settings](features.md).

## Watch out for

- A token answers for its owner without a second factor. `{{ cookiecutter.config_prefix }}__MFA__PAUSE_TOKENS` holds back those of
  somebody who must have one and doesn't: see [two-factor](two-factor.md).
- Asking to delete an account deletes its tokens for good, and signing back in doesn't bring them back.
