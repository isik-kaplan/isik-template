"""A person's rows, model by model, for deleting their account (ISIK['DJANGO']['ACCOUNTS']['ERASURES']).

Erasing deletes all of them anyway, by cascade. These say what anonymizing does: the account stays as a
tombstone with these fields cleared, and the rows below go, since each is the person or a way in as them.
Their groups and permissions, and feature grants stay with the tombstone, which can no longer
sign in: they say what was done, and hold nothing personal.
"""

from isik.django.apps.accounts.erasures import erasure

from apps.users.models.user import User


def tombstone_address(user):
    """Still unique, and .invalid can never be delivered to."""
    return f"deleted-{user.pk}@example.invalid"


erasure(
    User,
    anonymize={
        "email": tombstone_address,
        "username": None,
        "first_name": "",
        "last_name": "",
{%- if cookiecutter.phone != "excluded" %}
        "phone": None,
        "phone_verified": False,
{%- endif %}
        "language": "",
        "time_zone": "",
        "age_checked_on": None,
        "age_checked_against": None,
        "age_asked_from": None,
    },
)

for label in (
    "account.EmailAddress",
{%- if cookiecutter.social_login != "excluded" %}
    "socialaccount.SocialAccount",
{%- endif %}
    "mfa.Authenticator",
    "usersessions.UserSession",
{%- if cookiecutter.profile_photo != "excluded" %}
    # Its file goes with the row (apps/users/profile_photo.py).
    "users.ProfilePhoto",
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    "tokens.PersonalAccessToken",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    "oauth2_provider.AccessToken",
    "oauth2_provider.RefreshToken",
    "oauth2_provider.IDToken",
    "oauth2_provider.Grant",
    "oauth2_provider.DeviceGrant",
    "oauth_provider.Application",
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}
    "notifications.Endpoint",
{%- endif %}
):
    erasure(label, delete=True)

# Not what kind of account it was either.
erasure("users.UserLabel", via="user", delete=True)
erasure("notifications.OneOffReceipt", via="user", delete=True)
erasure("common.IdempotencyClaim", via="claimed_by", delete=True)
