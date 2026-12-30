import pkgutil
import re

import allauth.socialaccount.providers as providers_package
from django.core.exceptions import ImproperlyConfigured


# Adding a provider? Check whether to trust its word that an address is confirmed, and that of whoever it takes the word
# of. allauth believes some (Yahoo, Zoom) that never say; from one we don't trust, SocialAccountAdapter must mark the
# address unverified, so its person confirms it by mail.
OIDC = "openid_connect"
# What an issuer is called: its callback, its credentials' variables and its button's name.
ISSUER = re.compile(r"[a-z][a-z0-9_-]*")

# The providers whose login can carry a verified `auth_time`, so a sign-in there can prove it is the person again,
# and whether one does unless `<ID>__FRESH_SIGN_IN` says. OpenID Connect must report it when asked; Google only
# once its console's session age claims are on. Any other (Microsoft's included, read from Graph) never carries it.
FRESH_SIGN_IN = {OIDC: True, "google": False}


def provider_of(entry: str) -> str:
    """The allauth provider an entry names: `openid_connect:<issuer>` is openid_connect's."""
    return entry.partition(":")[0]


def social_login_provider_ids(requested: list[str]) -> list[str]:
    """Fails startup on an unknown or repeated provider, which would otherwise be a dead login button. Each
    OpenID Connect issuer is `openid_connect:<issuer>`, so several can sit side by side."""
    ids = [provider_id.strip() for provider_id in requested if provider_id.strip()]
    # base, oauth and oauth2 are shared bases, not providers.
    shipped = {name for _, name, _ in pkgutil.iter_modules(providers_package.__path__)} - {"base", "oauth", "oauth2"}
    unknown = sorted({provider_of(entry) for entry in ids} - shipped)
    if unknown:
        raise ImproperlyConfigured(f"SOCIAL_LOGIN__PROVIDERS names unknown providers: {', '.join(unknown)}")
    unnamed = sorted(
        entry for entry in ids if (provider_of(entry) == OIDC) != bool(ISSUER.fullmatch(entry.partition(":")[2]))
    )
    if unnamed:
        raise ImproperlyConfigured(
            f"SOCIAL_LOGIN__PROVIDERS needs each OpenID Connect issuer as {OIDC}:<issuer>, a-z first, "
            f"and nothing else with a colon: {', '.join(unnamed)}"
        )
    repeated = sorted({provider_id for provider_id in ids if ids.count(provider_id) > 1})
    if repeated:
        raise ImproperlyConfigured(f"SOCIAL_LOGIN__PROVIDERS names a provider more than once: {', '.join(repeated)}")
    return ids


def social_app(entry: str, environ, prefix: str) -> dict:
    """One app's settings, read from `<prefix>__<ID>__*`: the provider's id, or an issuer's own name."""
    provider, _, issuer = entry.partition(":")
    variables = f"{prefix}__{(issuer or provider).upper().replace('-', '_')}"
    app = {
        "client_id": environ.get(f"{variables}__CLIENT_ID", ""),
        "secret": environ.get(f"{variables}__CLIENT_SECRET", ""),
        # Apple's Team ID; its secret is the Key ID, and the key itself is __CERTIFICATE_KEY below.
        "key": environ.get(f"{variables}__KEY", ""),
    }
    # Left blank it is unset, as any other setting is.
    fresh = environ.get(f"{variables}__FRESH_SIGN_IN") or None
    if fresh is not None:
        if fresh.lower() not in ("true", "false"):
            raise ImproperlyConfigured(f"{variables}__FRESH_SIGN_IN is true or false, not {fresh!r}")
        if fresh.lower() == "true" and provider not in FRESH_SIGN_IN:
            raise ImproperlyConfigured(
                f"{variables}__FRESH_SIGN_IN: {provider} never reports when it last challenged anybody, "
                "so a sign-in there can't prove it is them"
            )
    if provider in FRESH_SIGN_IN:
        app["settings"] = {"fresh_sign_in": FRESH_SIGN_IN[provider] if fresh is None else fresh.lower() == "true"}
    certificate_key = environ.get(f"{variables}__CERTIFICATE_KEY")
    if certificate_key:
        # One line in .env, with \n for its line breaks, like the APNs key.
        app.setdefault("settings", {})["certificate_key"] = certificate_key.replace("\\n", "\n")
    if issuer:
        # The issuer's name builds its callback URL, so it must match the IdP's registered redirect_uri.
        app["provider_id"] = issuer
        # Named as the web's button names it when nothing else does: customer-login reads Customer Login.
        named = " ".join(word.capitalize() for word in re.split(r"[_-]", issuer))
        app["name"] = environ.get(f"{variables}__NAME", named)
        app["settings"]["server_url"] = environ.get(f"{variables}__SERVER_URL", "")
    return app


def social_account_providers(entries: list[str], environ, prefix: str) -> dict:
    """SOCIALACCOUNT_PROVIDERS: settings, not SocialApp rows, so there is nothing to seed. Issuers share one."""
    providers = {}
    for entry in entries:
        providers.setdefault(provider_of(entry), {"APPS": []})["APPS"].append(social_app(entry, environ, prefix))
    return providers


def social_login_only(only: bool, provider_ids: list[str], debug: bool, *, enabled: bool = True) -> bool:
    """Fails startup when nobody could sign in at all; in development a superuser still can, in the admin. Social
    login switched off is refused outright, development too: it is a setting to fix, not a provider to add."""
    if only and not enabled:
        raise ImproperlyConfigured(
            "SOCIAL_LOGIN__ONLY needs SOCIAL_LOGIN__ENABLED on: passwords are off, so nobody could sign in. "
            "Turn SOCIAL_LOGIN__ENABLED on, or SOCIAL_LOGIN__ONLY off."
        )
    if only and not provider_ids and not debug:
        raise ImproperlyConfigured("SOCIAL_LOGIN__ONLY needs at least one provider in SOCIAL_LOGIN__PROVIDERS")
    return only


def reauthentication_methods(only: bool) -> list[str]:
    """A proof counts whatever its method. Without passwords a code by email takes the password's place."""
    return ["code", "mfa"] if only else ["password", "mfa"]
