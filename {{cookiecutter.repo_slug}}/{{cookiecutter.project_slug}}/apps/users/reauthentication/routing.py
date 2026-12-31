"""allauth's headless routes pointed at the gated subclasses; included first so these resolve.

Read off allauth's patterns, so a moved or added route isn't silently left ungated.
"""

from django.urls import URLResolver, path

{% if cookiecutter.invitations != "excluded" -%}
from apps.invitations.headless import ResendEmailVerificationCodeView, VerifyEmailView
{% endif -%}
from apps.users import headless_urls
from apps.users.reauthentication.gate import ProvesWhoTheyAre
from apps.users.reauthentication.views.change_password import ChangePasswordView
from apps.users.reauthentication.views.manage_email import ManageEmailView
{%- if cookiecutter.phone != "excluded" %}
from apps.users.reauthentication.views.manage_phone import ManagePhoneView
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.reauthentication.views.manage_providers import ManageProvidersView
{%- endif %}
from apps.users.reauthentication.views.manage_recovery_codes import ManageRecoveryCodesView
from apps.users.reauthentication.views.manage_totp import ManageTOTPView
from apps.users.reauthentication.views.manage_webauthn import ManageWebAuthnView
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.reauthentication.views.provider_token import ProviderTokenView
from apps.users.reauthentication.views.redirect_to_provider import RedirectToProviderView
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
from apps.users.reauthentication.views.resend_phone_code import ResendPhoneCodeView
{%- endif %}
from apps.users.reauthentication.views.sessions import SessionsView


GATED_VIEWS = (
    ChangePasswordView,
    ManageEmailView,
{%- if cookiecutter.phone != "excluded" %}
    ManagePhoneView,
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    ManageProvidersView,
{%- endif %}
    ManageRecoveryCodesView,
    ManageTOTPView,
    ManageWebAuthnView,
{%- if cookiecutter.social_login != "excluded" %}
    ProviderTokenView,
    RedirectToProviderView,
{%- endif %}
    SessionsView,
)

# The views served in place of allauth's: the gated ones, and those changed otherwise.
{% if cookiecutter.invitations == "excluded" and cookiecutter.phone == "excluded" -%}
OWN_VIEWS = GATED_VIEWS
{%- else -%}
OWN_VIEWS = (
    *GATED_VIEWS,
{%- if cookiecutter.phone != "excluded" %}
    ResendPhoneCodeView,
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    ResendEmailVerificationCodeView,
    VerifyEmailView,
{%- endif %}
)
{%- endif %}


def walk(patterns, prefix=""):
    """(full route, callback) for every view under `patterns`."""
    for pattern in patterns:
        route = prefix + str(pattern.pattern)
        if isinstance(pattern, URLResolver):
            yield from walk(pattern.url_patterns, route)
        else:
            yield route, pattern.callback


def gated_headless_urlpatterns():
    # Each view's other base is the allauth view it replaces.
    replacing = {next(base for base in view.__bases__ if base is not ProvesWhoTheyAre): view for view in OWN_VIEWS}
    patterns = []
    for route, callback in walk(headless_urls.urlpatterns):
        if callback.view_class in replacing:
            view = replacing[callback.view_class].as_api_view(**callback.view_initkwargs)
{%- if cookiecutter.social_login != "excluded" %}
            if vars(callback).get("needs_passwords"):
                view = headless_urls.with_passwords_only(view)
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
            if vars(callback).get("needs_phones"):
                view = headless_urls.while_phones_are_on(view)
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
            if vars(callback).get("needs_social_login"):
                view = headless_urls.while_social_login_is_on(view)
{%- endif %}
            patterns.append(path(route, view))
    return patterns
