from allauth.headless.account import views as account
from allauth.headless.base.views import ConfigView
from allauth.headless.mfa import views as mfa
{%- if cookiecutter.social_login != "excluded" %}
from allauth.headless.socialaccount.views import ProviderSignupView
{%- endif %}
from allauth.headless.spec import views as spec
from allauth.headless.tokens.views import RefreshTokenView
from django.urls import include, path

from apps.users import headless_urls
from apps.users.reauthentication.gate import ProvesWhoTheyAre
from apps.users.reauthentication.routing import GATED_VIEWS, OWN_VIEWS, gated_headless_urlpatterns, walk


SIGNS_IN = "signs somebody in or finishes signing them in, so there is no session yet to prove anything to"
PROVES = "is itself one of the ways to prove who they are, so demanding a proof first would never end"
READS = "only reads, and changes nothing a stranger holding the session could use"
# Each allauth view left ungated, and why it is no act: one released without a place here fails the suite.
NOT_AN_ACT = {
    account.LoginView: SIGNS_IN,
    account.ConfirmLoginCodeView: SIGNS_IN,
    account.SignupView: SIGNS_IN,
{%- if cookiecutter.social_login != "excluded" %}
    ProviderSignupView: SIGNS_IN,
{%- endif %}
    mfa.AuthenticateView: SIGNS_IN,
    mfa.AuthenticateWebAuthnView: SIGNS_IN,
    mfa.LoginWebAuthnView: SIGNS_IN,
    account.ReauthenticateView: PROVES,
    account.RequestReauthenticationCodeView: PROVES,
    account.ConfirmReauthenticationCodeView: PROVES,
    account.ResendReauthenticationCodeView: PROVES,
    mfa.ReauthenticateView: PROVES,
    mfa.ReauthenticateWebAuthnView: PROVES,
    account.RequestPasswordResetView: "mails a link to an address already on the account, and only that mail opens it",
    account.ResetPasswordView: "is proved by the key in the mailed link, a stronger proof than any session",
    account.VerifyEmailView: "is proved by the mailed link's key and only confirms an address already added",
    account.ResendEmailVerificationCodeView: "sends a code to an address already added and changes nothing else",
    account.VerifyPhoneView: "is proved by the code sent to the number and only confirms a number already added",
    account.ResendPhoneVerificationCodeView: "sends a code to a number already added and changes nothing else",
    account.SessionView: "reads the session, and its DELETE signs this session out, which only ever gives access up",
    mfa.AuthenticatorsView: READS,
    ConfigView: READS,
    spec.OpenAPIHTMLView: READS,
    spec.OpenAPIJSONView: READS,
    spec.OpenAPIYAMLView: READS,
    RefreshTokenView: "trades a refresh token the app already holds for a new one, and widens nothing",
}


def replaced(views=OWN_VIEWS):
    return {next(base for base in view.__bases__ if base is not ProvesWhoTheyAre) for view in views}


def test_every_allauth_route_is_gated_or_says_why_it_is_no_act():
    routed = {callback.view_class for _, callback in walk(headless_urls.urlpatterns)}

    assert routed - replaced() - set(NOT_AN_ACT) == set()


def test_no_view_is_both_gated_and_excused():
    assert replaced(GATED_VIEWS) & set(NOT_AN_ACT) == set()


def test_every_gated_view_replaces_a_route_allauth_serves():
    swapped = {callback.view_class for _, callback in walk(gated_headless_urlpatterns())}

    assert swapped == set(OWN_VIEWS)


def test_a_nested_route_is_walked_with_every_prefix_above_it():
    view = ConfigView.as_view()

    assert list(walk([path("outer/", include([path("inner/", include([path("leaf", view)]))]))])) == [
        ("outer/inner/leaf", view)
    ]


def test_each_gated_route_sits_where_allauth_put_it_and_keeps_its_settings_gate():
    """Built here rather than read off the mounted routes: those were built at import, before any test could change
    what builds them."""
    flags = ("needs_passwords", "needs_phones", "needs_social_login")
    served = {route: callback for route, callback in walk(headless_urls.urlpatterns)}

    gated = [
        (route, [flag for flag in flags if getattr(view, flag, False)])
        for route, view in walk(gated_headless_urlpatterns())
    ]

    assert gated == [(route, [flag for flag in flags if vars(served[route]).get(flag)]) for route, _ in gated]
{%- if cookiecutter.phone != "excluded" or cookiecutter.social_login != "excluded" %}
    assert any(gates for _, gates in gated)
{%- endif %}
