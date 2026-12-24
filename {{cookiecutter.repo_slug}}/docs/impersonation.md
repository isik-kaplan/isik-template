# Acting as a user

Support can sign in as somebody to see what they see. The person is told every time, and everything done meanwhile is
recorded under the staff member's name.

On a person's page in the admin, **Sign in as** asks for a fresh proof and opens the site as them. A banner says so on
every page, and **Stop** returns to the staff member's own session. The admin's **Support sessions** lists who signed in
as whom, and when; the person sees their own on the profile's sessions page.

## Switching it

`{{ cookiecutter.config_prefix }}__IMPERSONATION__ENABLED`, {{ "on" if cookiecutter.impersonation == "on" else "off" }} by default. It takes `users:impersonate:user`, which
nobody but a superuser has until it is granted.

## What is refused

- Signing in as a superuser, as somebody who may do this themselves, or into a deactivated account.
- Every act that asks for a proof: passwords, addresses, second factors, tokens, deleting the account. Support can't
  prove they are the person. The code is `impersonating`.

## Holding back more

An act behind [a proof](sensitive-actions.md) is refused already. For anything else, ask whether support is behind the
request:

```python
from rest_framework.exceptions import PermissionDenied

from apps.users.impersonation import REFUSED_CODE, REFUSED_MESSAGE, impersonator_pk


def perform_create(self, serializer):
    if impersonator_pk(self.request) is not None:
        raise PermissionDenied(REFUSED_MESSAGE, code=REFUSED_CODE)
    super().perform_create(serializer)
```

Who may be signed in as is `refusal()` in `apps/users/impersonation.py`.

## Watch out for

- The person's notice can't be turned off, and shouldn't be: it is what makes this acceptable.
- History rows name the person as `user` and the staff member as `impersonator`, in their context.
- Both ends are audited, as `impersonation.started` and `impersonation.stopped`.
