{% if cookiecutter.social_login != "excluded" -%}
import os
{% endif -%}
import sys
from datetime import timedelta
from pathlib import Path

from corsheaders.defaults import default_headers
from django.conf.locale import LANG_INFO
from isik.django.apps.common.checks import Check, CheckOption, Severity
from isik.django.apps.notifications.channels import Channel

{% if cookiecutter.billing != "excluded" %}from apps.billing.pairs import lists, pairs
{% endif %}from apps.common.caches import configured_caches
{% if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}from apps.common.issued_tokens import token_prefix
{% endif %}from apps.common.logging.scrub import start_sentry
from apps.common.offered_languages import offered_languages
from apps.common.on_off_or_site import between, number_or_site, on_off_or_site{% if cookiecutter.billing != "excluded" %}, one_of{% endif %}
from apps.common.storages import configured_storage
from apps.notifications.push import push_credentials
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.oauth_provider import device_codes
from apps.oauth_provider.mode import oauth_provider_mode
{%- endif %}
from apps.users.app_links import android_origins
from apps.users.deletion import deletion_backend, self_deletion
from apps.users.names import NameRequirement
{%- if cookiecutter.phone != "excluded" %}
from apps.users.phone_switch import phone_settings
{%- endif %}
from apps.users.session_lifetime import app_session_days
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.social_login import (
    provider_of,
    reauthentication_methods,
    social_account_providers,
    social_login_only,
    social_login_provider_ids,
)
{%- endif %}

from . import __version__
from .config import CONFIG as config  # Django thinks CONFIG is a setting if it is all caps  # NOQA


BASE_DIR = Path(__file__).resolve().parent.parent

DEBUG = config.DEBUG
SECRET_KEY = config.SECRET_KEY
# Not SECRET_KEY, so rotating the signing key does not cost every stored secret.
CREDENTIAL_KEY = config.CREDENTIAL_KEY

# "localhost" is only for the container-internal Docker healthcheck. admin.<domain> is the frontend's, listed so
# allauth takes it as a place to send somebody back to after a provider.
ALLOWED_HOSTS = [
    config.DOMAIN,
    f"api.{config.DOMAIN}",
    f"admin.{config.DOMAIN}",
    f"auth.{config.DOMAIN}",
    "localhost",
]


{%- if cookiecutter.social_login != "excluded" %}
SOCIAL_LOGIN_ENABLED = config.SOCIAL_LOGIN.ENABLED
# Off, the providers are as if none were listed: none is installed, offered or accepted.
SOCIAL_LOGIN_PROVIDER_IDS = social_login_provider_ids(config.SOCIAL_LOGIN.PROVIDERS) if SOCIAL_LOGIN_ENABLED else []
SOCIAL_LOGIN_ONLY = social_login_only(
    config.SOCIAL_LOGIN.ONLY, SOCIAL_LOGIN_PROVIDER_IDS, DEBUG, enabled=SOCIAL_LOGIN_ENABLED
)
{%- endif %}
# erase or anonymize. For a backend of your own, set ISIK's DELETION_BACKEND below to its class instead.
ACCOUNT_DELETION = config.ACCOUNTS.DELETION
# true, false, or site: the admin's site settings decide, with the days below (apps.users.site_decides).
ACCOUNT_SELF_DELETION = self_deletion(config.ACCOUNTS.SELF_DELETION)
ACCOUNT_DELETION_AFTER_DAYS = config.ACCOUNTS.DELETION_AFTER_DAYS
# Days, 0 for until they sign out, or site (apps.users.app_sessions).
ACCOUNT_APP_SESSION_DAYS = app_session_days(config.ACCOUNTS.APP_SESSION_DAYS)
{%- if cookiecutter.profile_photo != "excluded" %}
PROFILE_PHOTO = on_off_or_site("ACCOUNTS__PROFILE_PHOTO", config.ACCOUNTS.PROFILE_PHOTO)
{%- else %}
PROFILE_PHOTO = False
{%- endif %}
DELETE_INACTIVE = on_off_or_site("ACCOUNTS__INACTIVE__DELETE", config.ACCOUNTS.INACTIVE.DELETE)
INACTIVE_AFTER_DAYS = between("ACCOUNTS__INACTIVE__AFTER_DAYS", config.ACCOUNTS.INACTIVE.AFTER_DAYS, 90, 3650)
INACTIVE_WARNING_DAYS = between("ACCOUNTS__INACTIVE__WARNING_DAYS", config.ACCOUNTS.INACTIVE.WARNING_DAYS, 7, 89)
MINIMUM_AGE = number_or_site("ACCOUNTS__MINIMUM_AGE", config.ACCOUNTS.MINIMUM_AGE)
STORE_AGE_CHECK = on_off_or_site("ACCOUNTS__STORE_AGE_CHECK", config.ACCOUNTS.STORE_AGE_CHECK)
REFUSE_TEMPORARY_EMAILS = on_off_or_site("ACCOUNTS__REFUSE_TEMPORARY_EMAILS", config.ACCOUNTS.REFUSE_TEMPORARY_EMAILS)
UNCLEAR_BOUNCES = number_or_site("EMAIL__UNCLEAR_BOUNCES", config.EMAIL.UNCLEAR_BOUNCES)
STORE_AGE_REGIONS = [region.strip().upper() for region in config.ACCOUNTS.STORE_AGE_REGIONS if region.strip()]
{%- if cookiecutter.data_export != "excluded" %}
DATA_EXPORT = on_off_or_site("DATA_EXPORT__ENABLED", config.DATA_EXPORT.ENABLED)
DATA_EXPORT_EVERY_DAYS = between("DATA_EXPORT__EVERY_DAYS", config.DATA_EXPORT.EVERY_DAYS, 0, 365)
DATA_EXPORT_KEEP_DAYS = between("DATA_EXPORT__KEEP_DAYS", config.DATA_EXPORT.KEEP_DAYS, 1, 90)
{%- else %}
DATA_EXPORT, DATA_EXPORT_EVERY_DAYS, DATA_EXPORT_KEEP_DAYS = False, 1, 7
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
PEOPLE_EXPORT = on_off_or_site("PEOPLE_EXPORT__ENABLED", config.PEOPLE_EXPORT.ENABLED)
PEOPLE_EXPORT_LEAST_DAYS = between("PEOPLE_EXPORT__LEAST_DAYS", config.PEOPLE_EXPORT.LEAST_DAYS, 1, 3650)
PEOPLE_EXPORT_MOST_DAYS = (
    between("PEOPLE_EXPORT__MOST_DAYS", int(config.PEOPLE_EXPORT.MOST_DAYS), PEOPLE_EXPORT_LEAST_DAYS, 3650)
    if config.PEOPLE_EXPORT.MOST_DAYS
    else None
)
PEOPLE_EXPORT_KEEP_DAYS = between(
    "PEOPLE_EXPORT__KEEP_DAYS",
    config.PEOPLE_EXPORT.KEEP_DAYS,
    PEOPLE_EXPORT_LEAST_DAYS,
    PEOPLE_EXPORT_MOST_DAYS or 3650,
)
{%- else %}
PEOPLE_EXPORT = False
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
OFFLINE = on_off_or_site("OFFLINE__ENABLED", config.OFFLINE.ENABLED)
OFFLINE_DAYS = between("OFFLINE__DAYS", config.OFFLINE.DAYS, 1, 90)
# Under site, staff may raise the days up to 90 without a restart.
OFFLINE_LONGEST = timedelta(days=90 if OFFLINE == "site" else OFFLINE_DAYS)
{%- else %}
OFFLINE, OFFLINE_DAYS = False, 30
{%- endif %}

INSTALLED_APPS = [
    "django_hosts",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    "django.contrib.sites",
    "whitenoise.runserver_nostatic",
    "corsheaders",
    "pgtrigger",
    "pghistory",
    "isik.django.apps.common",
    "isik.django.apps.accounts",
    # Writes apps.users.permissions after each migrate, and stops Django's own add/change/delete/view ones.
    "isik.django.apps.permissions",
    # isik's mechanism; the tables are apps.notifications'.
    "isik.django.apps.notifications",
    "isik.django.apps.notifications.audience",
    # isik's mechanism again; the tables are apps.features'.
    "isik.django.apps.features",
    "django_filters",
    "rest_framework",
    "drf_spectacular",
    "allauth",
    "allauth.account",
{%- if cookiecutter.social_login != "excluded" %}
    "allauth.socialaccount",
    # Once each: several OpenID Connect issuers are one provider's apps.
    *dict.fromkeys(f"allauth.socialaccount.providers.{provider_of(entry)}" for entry in SOCIAL_LOGIN_PROVIDER_IDS),
{%- endif %}
    "allauth.usersessions",
    "allauth.mfa",
    "allauth.headless",
{%- if cookiecutter.oauth_provider != "excluded" %}
    "oauth2_provider",
{%- endif %}
    "isik.django.apps.scheduling",
    # isik's mechanism; the tables are apps.tasks'.
    "isik.django.apps.tasks",
{%- if cookiecutter.__attachments != "excluded" %}
    # isik's mechanisms again; the tables are apps.attachments', apps.references'{% if cookiecutter.legal_documents != "excluded" %} and apps.documents'{% endif %}.
    "isik.django.apps.attachments",
    "isik.django.apps.references",
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    "isik.django.apps.documents",
{%- endif %}
    "django_celery_results",
    "apps.common.apps.CommonConfig",
    "apps.core.apps.CoreConfig",
    "apps.users.apps.UsersConfig",
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    "apps.tokens.apps.TokensConfig",
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    "apps.impersonation.apps.ImpersonationConfig",
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    "apps.invitations.apps.InvitationsConfig",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    "apps.oauth_provider.apps.OAuthProviderConfig",
{%- endif %}
    # isik's mechanism; the table is {{ "apps.billing" if cookiecutter.billing != "excluded" else "apps.notifications" }}'s.
    "isik.django.apps.inbound",
{%- if cookiecutter.billing != "excluded" %}
    # isik's mechanism; the tables are apps.billing's.
    "isik.django.apps.billing",
    "apps.billing.apps.BillingConfig",
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
    # isik's mechanism; the table is apps.exports'.
    "isik.django.apps.exports",
    "apps.exports.apps.ExportsConfig",
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    # isik's mechanism; the log's table is apps.offline's.
    "isik.django.apps.sync",
    "apps.offline.apps.OfflineConfig",
{%- endif %}
    "apps.notifications.apps.NotificationsConfig",
    "apps.features.apps.FeaturesConfig",
    "apps.scheduling.apps.SchedulingConfig",
    "apps.tasks.apps.TasksConfig",
{%- if cookiecutter.__attachments != "excluded" %}
    "apps.attachments.apps.AttachmentsConfig",
    "apps.references.apps.ReferencesConfig",
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    "apps.documents.apps.DocumentsConfig",
{%- endif %}
]

MIDDLEWARE = [
    # Outermost, so it measures the body last and sees answers made above CommonMiddleware.
    "apps.common.middleware.content_length.ContentLengthMiddleware",
    # Before django-hosts: the Docker healthcheck's Host: localhost matches no pattern.
    "apps.common.middleware.health_check.HealthCheckMiddleware",
    "django_hosts.middleware.HostsRequestMiddleware",
    # Before anything that may answer early (CommonMiddleware), or the response lacks CORS headers.
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    # After AuthenticationMiddleware, which decides whether a request that sent a session cookie is signed in.
    "isik.django.apps.common.middleware.DeadSessionCookieMiddleware",
    # After AuthenticationMiddleware: the user's saved language beats the browser's.
    "apps.common.middleware.language.UserLanguageMiddleware",
    "apps.common.middleware.reader_zone.ReaderZoneMiddleware",
    # After AuthenticationMiddleware: stamps request.user as the pghistory actor{% if cookiecutter.impersonation != "excluded" %}, or support's staff member
    # signed in as them{% endif %}.
    "{% if cookiecutter.impersonation != "excluded" %}apps.common.middleware.history{% else %}isik.django.apps.common.middleware{% endif %}.HistoryContextMiddleware",
    # Below the history context, so the actor is already on its line.
    "apps.common.middleware.request_log.RequestLogMiddleware",
    # Outside the second-factor gate: somebody it turns back is still using their account.
    "apps.users.last_use.LastUseMiddleware",
    # Below the request log, so the refusals of both are logged too. Age first: a second factor is no use to somebody
    # who may not have an account.
    "apps.users.age_gate.AgeGateMiddleware",
    "apps.users.second_factor_gate.SecondFactorGateMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "django_hosts.middleware.HostsResponseMiddleware",
]

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "console": {"()": "apps.common.logging.formatters.ConsoleFormatter"},
        "json": {"()": "apps.common.logging.formatters.JSONFormatter"},
    },
    "handlers": {
        "stdout": {"class": "logging.StreamHandler", "stream": sys.stdout, "formatter": config.LOGGING.FORMAT},
    },
    "root": {"handlers": ["stdout"], "level": "WARNING"},
    "loggers": {
        "{{ cookiecutter.project_slug }}": {"level": "INFO"},
        # No propagation: lowering the logger above cannot quieten an audit record.
        "{{ cookiecutter.project_slug }}.audit": {"level": "INFO", "handlers": ["stdout"], "propagate": False},
        "django.security": {"level": "INFO"},
        # ERROR, not off: a 500 raised outside the request-log middleware still lands.
        "django.request": {"level": "ERROR"},
        # Logs every query at DEBUG.
        "django.db.backends": {"level": "WARNING"},
        "celery": {"level": "WARNING"},
    },
}

# Only the fallback where no request picks a host (shell, management commands).
ROOT_URLCONF = "{{ cookiecutter.project_slug }}.urls.api"
ROOT_HOSTCONF = "{{ cookiecutter.project_slug }}.hosts"
DEFAULT_HOST = "api"
PARENT_HOST = config.DOMAIN
PROJECT_NAME = config.NAME

SITE_ID = 1

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
            ],
            # allauth's email templates use blocktranslate without loading i18n.
            "builtins": ["django.templatetags.i18n"],
        },
    },
]

WSGI_APPLICATION = "{{ cookiecutter.project_slug }}.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": config.DB.NAME,
        "USER": config.DB.USER,
        "PASSWORD": config.DB.PASSWORD,
        "HOST": config.DB.HOST,
        "PORT": config.DB.PORT,
        # Idempotency claims need a transaction to commit inside. Opt out with isik's not_atomic(reason).
        "ATOMIC_REQUESTS": True,
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

AUTH_USER_MODEL = "users.User"

# Spelled by defining module, not the package re-export: allauth records a social login under that
# path, and a session whose path is not listed here is anonymous from its next request.
AUTHENTICATION_BACKENDS = [
    "apps.users.backends.authentication.AuthenticationBackend",
    "apps.users.backends.permissions.PermissionsBackend",
]

# What a signup asks somebody to be called.
NAME_REQUIREMENT = NameRequirement.named(config.ACCOUNTS.NAME_REQUIREMENT)
{%- if cookiecutter.phone == "excluded" %}
PHONE_ENABLED = False
# What accounts do with numbers: none here, as generated.
PHONE = "none"
ACCOUNT_LOGIN_METHODS = NAME_REQUIREMENT.login_methods
# The handle is listed optional under every requirement, so the API schema never changes;
# apps.users.signup_form applies the requirement. Unlisted, allauth would drop the field.
ACCOUNT_SIGNUP_FIELDS = ["email*", "username", "password1*"]
{%- else %}
# PHONE is what accounts do with numbers now: the generated requirement while ACCOUNTS__PHONE__ENABLED is on,
# none while off. The login methods and signup fields follow from it.
_PHONE_REQUIREMENT = {{ cookiecutter.phone|tojson }}
_PHONE = phone_settings(
    _PHONE_REQUIREMENT, enabled=config.ACCOUNTS.PHONE.ENABLED, login_methods=NAME_REQUIREMENT.login_methods
)
PHONE_ENABLED = _PHONE["PHONE_ENABLED"]
PHONE = _PHONE["PHONE"]
ACCOUNT_LOGIN_METHODS = _PHONE["ACCOUNT_LOGIN_METHODS"]
ACCOUNT_SIGNUP_FIELDS = _PHONE["ACCOUNT_SIGNUP_FIELDS"]
{%- endif %}
ACCOUNT_SIGNUP_FORM_CLASS = "apps.users.signup_form.SignupNames"
# allauth's default is the handle, which somebody may not have. Shown to the person themselves and in their mail.
ACCOUNT_USER_DISPLAY = "apps.users.names.label"
ACCOUNT_ADAPTER = "apps.users.adapters.account.AccountAdapter"
{%- if cookiecutter.social_login != "excluded" %}
SOCIALACCOUNT_ADAPTER = "apps.users.adapters.social_account.SocialAccountAdapter"
# True would commit the provider's username unconfirmed on a first social signup.
SOCIALACCOUNT_AUTO_SIGNUP = False
{%- endif %}
ACCOUNT_EMAIL_VERIFICATION = "mandatory"
ACCOUNT_EMAIL_NOTIFICATIONS = True
{%- if cookiecutter.social_login == "excluded" %}
# A proof counts whatever its method; generated without social login, passwords are always the way in.
ACCOUNT_REAUTHENTICATION_METHODS = ["password", "mfa"]
{%- else %}
ACCOUNT_REAUTHENTICATION_METHODS = reauthentication_methods(SOCIAL_LOGIN_ONLY)
{%- endif %}
# Off in allauth, which leaves its own email and first-password acts unasked; providers follow it. The account
# adapter answers from our single-use proof, which also counts what a provider or an emailed code proved.
ACCOUNT_REAUTHENTICATION_REQUIRED = True
{%- if cookiecutter.phone != "excluded" %}
# allauth spends its 1/m on every request to the phone page: its GET, and the change the reauthentication
# gate turns back, so the change after the proof was refused. Each change still costs a fresh proof.
ACCOUNT_RATE_LIMITS = {"change_phone": "30/m/user"}
# Both off in allauth, which leaves a mistyped number, or a text that never arrived, an account nobody
# can sign in to: each login texts the same number again. True allows two of each.
ACCOUNT_PHONE_VERIFICATION_SUPPORTS_CHANGE = True
ACCOUNT_PHONE_VERIFICATION_SUPPORTS_RESEND = True
{%- endif %}
# False, not {}: allauth .update()s its defaults with this, so {} would disable nothing.
if not config.RATE_LIMITS.ENABLED:  # see pyproject.toml's coverage exclude_lines for why
    ACCOUNT_RATE_LIMITS = False

# On costs a write per request; off, last_seen_at never moves.
USERSESSIONS_TRACK_ACTIVITY = False

# Off, allauth mounts no setup route, and the adapter says nobody has a factor, so no sign-in asks for one.
MFA_ENABLED = config.MFA.ENABLED
MFA_SUPPORTED_TYPES = ["totp", "recovery_codes", "webauthn"] if MFA_ENABLED else []
# Checked at startup by apps.users.second_factor_requirement's system check. site hands it, the date and the token
# pause to the admin's site settings (apps.users.site_decides).
MFA_REQUIRED = config.MFA.REQUIRED
MFA_REQUIRED_FROM = config.MFA.REQUIRED_FROM
MFA_PAUSE_TOKENS = config.MFA.PAUSE_TOKENS
MFA_ADAPTER = "apps.users.adapters.mfa.MFAAdapter"
MFA_WEBAUTHN_ANDROID_ORIGINS = android_origins(config.APP_LINKS.ANDROID_CERT_SHA256)
# Otherwise the authenticator app shows the Site row's name, "example.com".
MFA_TOTP_ISSUER = PROJECT_NAME
# A passkey signs in on its own, standing for both factors. Not where only a provider may sign anybody in.
MFA_PASSKEY_LOGIN_ENABLED = MFA_ENABLED{% if cookiecutter.social_login != "excluded" %} and not SOCIAL_LOGIN_ONLY{% endif %}
MFA_RECOVERY_CODES_SHOW_ONCE = True

HEADLESS_ONLY = True
HEADLESS_SERVE_SPECIFICATION = True
# Adds "language" to the session/user payload.
HEADLESS_ADAPTER = "apps.users.headless.HeadlessAdapter"
HEADLESS_TOKEN_STRATEGY = "apps.users.app_sessions.AppSessionTokenStrategy"

FRONTEND_SCHEME = "http" if DEBUG else "https"


def _published_port(scheme: str) -> str:
    """':8090' for a browser's port that is not the scheme's own, so links reach a stack published elsewhere."""
    port = config.HTTPS_PORT if scheme == "https" else config.HTTP_PORT
    return "" if port == {"http": "80", "https": "443"}[scheme] else f":{port}"


FRONTEND_ORIGIN = f"{FRONTEND_SCHEME}://{config.DOMAIN}{_published_port(FRONTEND_SCHEME)}"
{%- if cookiecutter.people_export != "excluded" %}
ADMIN_ORIGIN = f"{FRONTEND_SCHEME}://admin.{config.DOMAIN}{_published_port(FRONTEND_SCHEME)}"
{%- endif %}
# Backstop in case a proxy drops X-Forwarded-Proto: allauth's links stay https outside DEBUG.
ACCOUNT_DEFAULT_HTTP_PROTOCOL = FRONTEND_SCHEME
# Absolute: the frontend is a different origin from auth.<domain>. Concatenated, not an f-string,
# so allauth's "{key}" placeholder survives.
HEADLESS_FRONTEND_URLS = {
    "account_signup": FRONTEND_ORIGIN + "/auth/signup",
    "account_reset_password": FRONTEND_ORIGIN + "/auth/forgot-password",
    "account_reset_password_from_key": FRONTEND_ORIGIN + "/auth/password-reset/{key}",
    "account_confirm_email": FRONTEND_ORIGIN + "/auth/verify-email/{key}",
{%- if cookiecutter.social_login != "excluded" %}
    "socialaccount_login_error": FRONTEND_ORIGIN + "/auth/provider-error",
{%- endif %}
}


{%- if cookiecutter.social_login != "excluded" %}


# Read from the environment, not config.py: the set of providers has no fixed schema.
_OAUTH_PREFIX = "{{ cookiecutter.config_prefix }}__OAUTH"
SOCIALACCOUNT_PROVIDERS = social_account_providers(SOCIAL_LOGIN_PROVIDER_IDS, os.environ, prefix=_OAUTH_PREFIX)
{%- endif %}

{%- if cookiecutter.oauth_provider == "excluded" %}
# Generated without an OAuth provider: nothing here registers, serves or approves an application.
OAUTH_PROVIDER_MODE = "off"
{%- else %}
# Its tables exist whatever the mode, so switching it on later is a restart, never a migration.
OAUTH_PROVIDER_MODE = oauth_provider_mode(config.OAUTH_PROVIDER.MODE, config.OAUTH_PROVIDER.SIGNING_KEY)
OAUTH_PROVIDER_APPLICATIONS_PER_USER = config.OAUTH_PROVIDER.APPLICATIONS_PER_USER
{%- endif %}

# Off, no token is made, listed or accepted; its tables stay, so switching it on is a restart.
{%- if cookiecutter.legal_documents != "excluded" %}
LEGAL_DOCUMENTS_ENABLED = {% if cookiecutter.legal_documents == "none" %}False{% else %}config.LEGAL_DOCUMENTS.ENABLED{% endif %}
{%- endif %}
# Off, nothing is uploaded, listed or served, and the sweep doesn't run; the files and tables stay.
ATTACHMENTS_ENABLED = {% if cookiecutter.__attachments == "excluded" %}False{% else %}config.ATTACHMENTS.ENABLED{% endif %}
# Off, nobody may sign in as somebody else; the support sessions already kept stay.
IMPERSONATION_ENABLED = {% if cookiecutter.impersonation == "excluded" %}False{% else %}config.IMPERSONATION.ENABLED{% endif %}
# Off, the store's webhook isn't served and nothing is granted from it; subscriptions and grants already made stay.
BILLING_ENABLED = {% if cookiecutter.billing == "excluded" %}False{% else %}config.BILLING.ENABLED{% endif %}
{%- if cookiecutter.billing != "excluded" %}
# By the name kept with each event and grant. One no longer in use stays listed while grants of its are left.
BILLING_BACKENDS = {"revenuecat": "apps.billing.revenuecat.RevenueCatStore"}
{%- endif %}
# Off, no invitation is issued, shown or lets anybody sign up; the ones already made stay.
INVITATIONS_ENABLED = {% if cookiecutter.invitations == "excluded" %}False{% else %}config.INVITATIONS.ENABLED{% endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
TOKEN_PREFIX = token_prefix(config.TOKENS.PREFIX)
{%- endif %}
PERSONAL_ACCESS_TOKENS_ENABLED = {% if cookiecutter.personal_access_tokens == "excluded" %}False{% else %}config.PERSONAL_ACCESS_TOKENS.ENABLED{% endif %}
# Off, nobody is served an endpoint and none is sent anything; its tables stay, so switching it on is a restart.
WEBHOOKS_ENABLED = {% if cookiecutter.webhooks == "excluded" %}False{% else %}config.WEBHOOKS.ENABLED{% endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
OAUTH2_PROVIDER_APPLICATION_MODEL = "oauth_provider.Application"
OAUTH2_PROVIDER = {
    "OIDC_ENABLED": True,
    "OIDC_RSA_PRIVATE_KEY": config.OAUTH_PROVIDER.SIGNING_KEY.replace("\\n", "\n"),
    # Only for discovery; the consent page words each scope itself.
    "SCOPES": {"openid": "Who you are", "profile": "Your name and username", "email": "Your email address"},
    "DEFAULT_SCOPES": ["openid"],
    "SCOPES_BACKEND_CLASS": "apps.oauth_provider.token_scopes.TokenScopes",
    # DOT's own advertises the profile and email claims and fills in neither.
    "OAUTH2_VALIDATOR_CLASS": "apps.oauth_provider.validators.OAuth2Validator",
    "REQUEST_APPROVAL_PROMPT": "auto",
    "PKCE_REQUIRED": True,
    "ALLOWED_REDIRECT_URI_SCHEMES": ["http", "https"] if DEBUG else ["https"],
    "REFRESH_TOKEN_REUSE_PROTECTION": True,
    # RFC 9700, ahead of DOT 4.0 making it the default.
    "COMPLIANT_BCP_RFC9700_IMPLICIT_GRANT": True,
    "COMPLIANT_BCP_RFC9700_PASSWORD_GRANT": True,
    "COMPLIANT_BCP_RFC9700_PKCE_METHOD": True,
    "COMPLIANT_BCP_RFC9700_ACCESS_TOKEN_TRANSPORT": True,
    "COMPLIANT_BCP_RFC9700_AUTHZ_RESPONSE_ISS": True,
    "COMPLIANT_BCP_RFC9700_TOKEN_STORAGE": True,
    # These make a shortfall fail check --deploy rather than warn.
    "COMPLIANT_BCP_RFC9700_REFRESH_TOKEN": True,
    "COMPLIANT_BCP_RFC9700_REDIRECT_URI_SCHEME": True,
    "COMPLIANT_BCP_RFC9700_REDIRECT_URI_MATCHING": True,
    "COMPLIANT_BCP_RFC9700_PKCE_REQUIRED": True,
    "ACCESS_TOKEN_GENERATOR": "apps.oauth_provider.issued.access_token",
    "REFRESH_TOKEN_GENERATOR": "apps.oauth_provider.issued.refresh_token",
    "CLIENT_SECRET_GENERATOR_CLASS": "apps.oauth_provider.issued.ClientSecret",
    "OAUTH_DEVICE_VERIFICATION_URI": FRONTEND_ORIGIN + "/device",
    "OAUTH_DEVICE_VERIFICATION_URI_COMPLETE": FRONTEND_ORIGIN + "/device?code={user_code}",
    "OAUTH_DEVICE_USER_CODE_GENERATOR": device_codes.user_code,
    "OAUTH_PRE_TOKEN_VALIDATION": [device_codes.spend_device_code],
}
{%- endif %}
# Absolute: DOT's authorize endpoint is on auth.<domain>, the sign-in page on the frontend.
LOGIN_URL = FRONTEND_ORIGIN + "/auth/login"

LANGUAGE_CODE = "en"
LANGUAGES = [
    (code, LANG_INFO[code]["name"])
    for code in [
{%- for code in cookiecutter.languages.split(',') %}
        "{{ code.strip() }}",
{%- endfor %}
    ]
]
# The ones people may see and pick, or site (apps.users.site_decides); the rest stay in the catalogs.
OFFERED_LANGUAGES = offered_languages(config.LANGUAGES.OFFERED, [code for code, _ in LANGUAGES], LANGUAGE_CODE)
LOCALE_PATHS = [BASE_DIR / "locale"]
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
# Not the Manifest variant: it needs collectstatic before any page with static files renders, tests included.
STORAGES = {
    "default": configured_storage(
        config.STORAGE.BACKEND,
        bucket_name=config.STORAGE.BUCKET_NAME,
        endpoint_url=config.STORAGE.ENDPOINT_URL,
        access_key_id=config.STORAGE.ACCESS_KEY_ID,
        secret_access_key=config.STORAGE.SECRET_ACCESS_KEY,
        region_name=config.STORAGE.REGION_NAME,
        addressing_style=config.STORAGE.ADDRESSING_STYLE,
    ),
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedStaticFilesStorage",
    },
}

# nginx always sets this header.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_SERIALIZER = "django_msgspec.sessions.JSONSerializer"
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
# Preload stays off: leaving the browsers' list takes months, so it is the owner's call.
SECURE_HSTS_SECONDS = 0 if DEBUG else 31_536_000
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
# W008: nginx or the load balancer redirects to https. W021: preload, as above.
SILENCED_SYSTEM_CHECKS = ["security.W008", "security.W021"]
# One session/CSRF cookie pair across every subdomain.
SESSION_COOKIE_DOMAIN = f".{config.DOMAIN}"
CSRF_COOKIE_DOMAIN = f".{config.DOMAIN}"


def _origins(hosts: list[str], debug: bool) -> list[str]:
    """Under DEBUG https too, for scripts/dev-tls.sh and the e2e stack. Each with the published port as well, where
    there is one: e2e reaches nginx on its own port from inside the network."""
    schemes = ["http", "https"] if debug else ["https"]
    return [
        f"{scheme}://{host}{port}"
        for host in hosts
        for scheme in schemes
        for port in dict.fromkeys(["", _published_port(scheme)])
    ]


CSRF_TRUSTED_ORIGINS = _origins(
    [config.DOMAIN, f"api.{config.DOMAIN}", f"admin.{config.DOMAIN}", f"auth.{config.DOMAIN}"], DEBUG
)
# The frontend's JS calls api./auth.<domain> directly - same site, but a different origin. admin.<domain> is
# the frontend too, serving the admin.
CORS_ALLOWED_ORIGINS = _origins([config.DOMAIN, f"admin.{config.DOMAIN}"], DEBUG)
CORS_ALLOW_CREDENTIALS = True
# Response headers the frontend reads; cross-origin JS sees no custom header unless named here.
CORS_EXPOSE_HEADERS = [
    "X-Reauthentication-Required",
    "X-Second-Factor-Required",
    "X-Session-Cleared",
    "ETag",
    "Retry-After",
    "X-Request-ID",
]
# A custom request header not listed here is refused at the preflight.
CORS_ALLOW_HEADERS = (
    *default_headers,
    "idempotency-key",
    "if-match",
    "if-none-match",
{%- if cookiecutter.offline != "excluded" %}
    "sync-protocol",
{%- endif %}
    # A listing by day is asked for in the reader's own.
    "x-time-zone",
)

# Rate limits count here, so it must be shared: a per-process cache multiplies every limit.
CACHES = configured_caches(config.CACHE.BACKEND, config.CACHE.HOST, config.CACHE.PORT, config.CACHE.PASSWORD)

THROTTLE_CLASSES = [
    "apps.common.api.throttling.AnonymousRateThrottle",
    "apps.common.api.throttling.UserRateThrottle",
    "apps.common.api.throttling.ScopedRateThrottle",
]

REST_FRAMEWORK = {
    "DEFAULT_THROTTLE_CLASSES": THROTTLE_CLASSES if config.RATE_LIMITS.ENABLED else [],
    "DEFAULT_THROTTLE_RATES": {
        "anon": config.RATE_LIMITS.ANONYMOUS,
        "user": config.RATE_LIMITS.USER,
        # A device's user code is short enough to guess at.
{%- if cookiecutter.oauth_provider != "excluded" %}
        "device_codes": "10/minute",
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
        # Each change a device sends counts, not each batch of them.
        "offline_changes": config.RATE_LIMITS.USER,
{%- endif %}
    },
    "PAGE_SIZE": 100,
    "DEFAULT_PAGINATION_CLASS": "isik.django.drf.pagination.PageNumberPagination",
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        # DRF's own, naming in the schema what each list sorts by.
        "isik.django.drf.viewsets.ordering.DeclaredOrderingFilter",
    ],
    # isik's own, for HistoryMixin's colliding operation ids and untyped paginated lists, marking the gated acts.
    "DEFAULT_SCHEMA_CLASS": "apps.common.api.schema.AutoSchema",
    "DEFAULT_PERMISSION_CLASSES": [
        "isik.django.drf.permissions.ReadOnly",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
        # The token is the session key, for non-browser clients - not a second auth system.
        "allauth.headless.contrib.rest_framework.authentication.XSessionTokenAuthentication",
        # After the session ones, whose answer to nobody signed in (403) is the one DRF gives.
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        "apps.users.authentication.PersonalAccessTokenAuthentication",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
        "apps.oauth_provider.authentication.ApplicationTokenAuthentication",
{%- endif %}
    ],
    "EXCEPTION_HANDLER": "apps.common.api.exception_handler.exception_handler",
    "DEFAULT_RENDERER_CLASSES": ("apps.common.api.renderers.JSONRenderer",),
    # JSON alone would answer 415 to multipart.
    "DEFAULT_PARSER_CLASSES": (
        "django_msgspec.rest_framework.JSONParser",
        "rest_framework.parsers.FormParser",
        "rest_framework.parsers.MultiPartParser",
    ),
}

PUSH_CREDENTIALS = push_credentials(
    apns_team_id=config.PUSH.APNS.TEAM_ID,
    apns_key_id=config.PUSH.APNS.KEY_ID,
    apns_key=config.PUSH.APNS.KEY,
    apns_keys={
        "sandbox": (config.PUSH.APNS.KEYS.SANDBOX.KEY_ID, config.PUSH.APNS.KEYS.SANDBOX.KEY),
        "production": (config.PUSH.APNS.KEYS.PRODUCTION.KEY_ID, config.PUSH.APNS.KEYS.PRODUCTION.KEY),
    },
    apns_topic=config.PUSH.APNS.TOPIC,
    fcm_credentials=config.PUSH.FCM.CREDENTIALS,
    web_vapid_key=config.PUSH.WEB.VAPID_KEY,
    web_subject=config.PUSH.WEB.SUBJECT,
)
{%- if cookiecutter.phone != "excluded" %}
SMS_SENDERS = {
    "console": {"BACKEND": "isik.django.sms.backends.console.SMSBackend"},
    # e2e reads codes from this file, on a volume its browser container shares.
    "file": {
        "BACKEND": "isik.django.sms.backends.filebased.SMSBackend",
        "OPTIONS": {"file_path": config.SMS.FILE_PATH},
    },
{%- if cookiecutter.sms == "twilio" %}
    "twilio": {
        "BACKEND": "isik.django.sms.backends.twilio.SMSBackend",
        "OPTIONS": {
            "account_sid": config.SMS.TWILIO.ACCOUNT_SID,
            "auth_token": config.SMS.TWILIO.AUTH_TOKEN,
            "from_": config.SMS.TWILIO.FROM,
        },
    },
{%- endif %}
}
# SMS__BACKEND overrides DEBUG's choice, as EMAIL__BACKEND does; a test run makes it isik's outbox.
SMS_SENDER = config.SMS.BACKEND if config.SMS.BACKEND in SMS_SENDERS else "console" if DEBUG else "{{ cookiecutter.sms }}"
# Said to whoever waits for a code, who would wait for good.
SMS_TO_LOG = SMS_SENDER == "console"
if config.SMS.BACKEND == "file":  # see pyproject.toml's coverage exclude_lines for why
    # isik warns of a sender that reaches no phone with DEBUG off; e2e's is meant to.
    SILENCED_SYSTEM_CHECKS = [*SILENCED_SYSTEM_CHECKS, "isik.W010"]
{%- endif %}
ISIK = {
    "DJANGO": {
        # Time-ordered ids: rows made later sort later, which keeps index pages filling in order.
        "PRIMARY_KEY": "isik.django.apps.common.db.models.uuid7",
        # The served document in one language, like the generated one: a caller's Accept-Language would
        # otherwise get it a document the committed clients do not match.
        "SCHEMA_LANGUAGE": LANGUAGE_CODE,
        # Each row says which build wrote it.
        "HISTORY": {
            # request_id is this request's own; correlation_id is nginx's, shared by what one page load caused.
            "CONTEXT_KEYS": ("version", "build", "request_id", "correlation_id"),
            # nginx hands it back on every response, and its add_header appends: a second setter sends it twice.
            "RETURN_REQUEST_ID": False,
            "CONTEXT_VERSION": __version__,
            "CONTEXT_BUILD": config.BUILD,
        },
        # The web app watches for this header to sign a tab out once the backend has dropped a dead session cookie.
        "SESSIONS": {"DEAD_SESSION_HEADER": "X-Session-Cleared"},
        "DRF": {"SHOWS_MISSING_PERMISSIONS": "apps.common.api.refusals.shows_missing_permissions"},
        "IDEMPOTENCY": {"CLAIM_MODEL": "common.IdempotencyClaim"},
{%- if cookiecutter.offline != "excluded" %}
        "SYNC": {
            "LOG_MODEL": "offline.SyncLogEntry",
            "OFFLINE_PERIOD": OFFLINE_LONGEST,
            # A day over, so a device back on its last day still finds its place.
            "RETENTION": OFFLINE_LONGEST + timedelta(days=1),
            "PAGE_LIMIT": 500,
            "LAG_WARNING": timedelta(minutes=1),
            "PUSH": {
                "OPTIONS": {
                    "MAX_ENTRIES": 100,
                    "MAX_BYTES": 1_000_000,
                    "THROTTLE_SCOPE": "offline_changes" if config.RATE_LIMITS.ENABLED else None,
                },
            },
        },
{%- endif %}
        "PERMISSIONS": {
            "DECLARATIONS": "apps.users.permissions.Permission",
            "DELETING_STALE": "apps.users.stale_permissions.deleting_stale",
        },
{%- if cookiecutter.__attachments != "excluded" %}
        # Written by the web app's scripts/tiptap-schema.ts from the editor's own extensions; a pre-commit hook and CI
        # fail when the two disagree.
        "RICHTEXT": {
            "SCHEMA_PATH": str(BASE_DIR / "richtext" / "tiptap-schema.json"),
            "REFERENCES": "apps.references.declarations",
        },
        "ATTACHMENTS": {
            "ATTACHMENT_MODEL": "attachments.Attachment",
            "MEMBERSHIP_MODEL": "attachments.AttachmentMembership",
            "USE_MODEL": "attachments.AttachmentUse",
            "LIBRARIES": "apps.attachments.libraries",
        },
        "REFERENCES": {"USE_MODEL": "references.ReferenceUse"},
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
        "DOCUMENTS": {
            "DOCUMENT_MODEL": "documents.Document",
            "VERSION_MODEL": "documents.DocumentVersion",
            "TEXT_MODEL": "documents.DocumentText",
        },
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
        # Left out while numbers are off, so nothing texts and no provider's credentials are asked for.
        **({"SMS": {"default": SMS_SENDERS[SMS_SENDER]}} if PHONE_ENABLED else {}),
{%- endif %}
        "CHECKS": {
            # So the next model added names its own table and indexes too.
            Check.DECLARED_NAMES: {CheckOption.ENABLED: True},
            # A warning in isik, since a project may mean it; here ATOMIC_REQUESTS is what idempotency counts on.
            Check.NOT_ATOMIC: {CheckOption.SEVERITY: Severity.ERROR},
            # Every scheduled task says what it is in the admin: a title and a sentence, not only its name.
            Check.SCHEDULED_TASK_DESCRIPTIONS: {CheckOption.ENABLED: True},
        },
        "NOTIFICATIONS": {
            "KIND_POLICY_MODEL": "notifications.NoticeKindPolicy",
            "KIND_NARROWING_MODEL": "notifications.KindNarrowing",
            "NOTICE_MODEL": "notifications.Notice",
            "FAN_OUT_SHARD_MODEL": "notifications.FanOutShard",
            "DELIVERY_MODEL": "notifications.Delivery",
            "WEBHOOK_DELIVERY_MODEL": "notifications.WebhookDelivery",
            "EMAIL_DELIVERY_MODEL": "notifications.EmailDelivery",
            "INBOX_DELIVERY_MODEL": "notifications.InboxDelivery",
            "DELIVERY_ATTEMPT_MODEL": "notifications.DeliveryAttempt",
            "SUBSCRIPTION_MODEL": "notifications.Subscription",
            "INBOX_ITEM_MODEL": "notifications.InboxItem",
            "ENDPOINT_MODEL": "notifications.Endpoint",
            "ENDPOINT_KIND_MODEL": "notifications.EndpointKind",
            "DEVICE_MODEL": "notifications.Device",
            "PUSH_DELIVERY_MODEL": "notifications.PushDelivery",
            # Every kind is declared in apps/notifications/kinds.py, so a name can't be invented at a call site.
            "REQUIRE_DECLARED_KINDS": True,
{%- if cookiecutter.webhooks == "excluded" %}
            "CHANNELS": (Channel.INBOX, Channel.EMAIL, *((Channel.PUSH,) if PUSH_CREDENTIALS else ())),
{%- else %}
            "CHANNELS": (
                Channel.INBOX,
                Channel.EMAIL,
                *((Channel.WEBHOOK,) if WEBHOOKS_ENABLED else ()),
                *((Channel.PUSH,) if PUSH_CREDENTIALS else ()),
            ),
            # Names the signature header receivers verify, so it's the slug: renaming the product mustn't move it.
            "PROJECT_NAME": {{ cookiecutter.project_slug.replace("_", "-")|tojson }},
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}
            # A user's endpoint is sent only notices meant for them.
            "ENDPOINT_OWNER_FIELD": "owner",
{%- endif %}
            "EMAIL_SENDER": "isik.django.apps.notifications.channels.email.send_from_mjml_templates",
            "EMAIL_CONTEXT": "apps.common.email.notice_email_context",
            "RECIPIENT_LANGUAGE": "apps.common.language.saved_language",
            "PUSH": PUSH_CREDENTIALS,
            "SUBSCRIPTION_FORCED_KIND": "notification_settings_forced",
            "KINDS_VISIBLE": "apps.notifications.visible_kinds.visible_kinds",
        },
        "ACCOUNTS": {
            # Asked at each request: under `site`, staff may have changed it since the start.
            "DELETION_AFTER": "apps.users.site_decides.deletion_after",
            "DELETION_BACKEND": deletion_backend(ACCOUNT_DELETION),
            # Which of a person's rows go and which stay, model by model.
            "ERASURES": "apps.users.erasures",
        },
        "FEATURES": {
            "FEATURE_MODEL": "features.Feature",
            "GRANT_MODEL": "features.FeatureGrant",
            "SWEEP_MODEL": "features.SweepCursor",
            "OVERRIDES_MODEL": "features.UserOverrides",
            "SETTINGS": "apps.features.declarations",
            # A grant's source: given by staff, a trial with an end{% if cookiecutter.billing != "excluded" %}, or a store subscription by whoever told of it{% endif %}.
            "GRANT_SOURCES": ("staff", "trial"{% if cookiecutter.billing != "excluded" %}, *BILLING_BACKENDS{% endif %}),
            # One run at the next boundary, rather than a minute's tick that almost always finds nothing.
            "SWEEP": "next_boundary",
{%- if cookiecutter.webhooks == "users" or cookiecutter.personal_access_tokens != "excluded" %}
            # A switched-off feature's grant and settings are declared whatever its switch says; off, nobody sees them.
            "FEATURES_VISIBLE": "apps.features.visible.visible_features",
            "SETTINGS_VISIBLE": "apps.features.visible.visible_settings",
{%- endif %}
        },
        "INBOUND": {
            "EVENT_MODEL": "{{ "billing" if cookiecutter.billing != "excluded" else "notifications" }}.InboundEvent",
            "BOUNCE_ADAPTER": config.EMAIL.BOUNCE_ADAPTER,
            "BOUNCE_WEBHOOK_KEY": config.EMAIL.BOUNCE_WEBHOOK_KEY,
            # A webhook whose handling failed is tried again after a minute, five, then every half hour.
            "BACKOFF": (60, 300, 1800),
            # About a day of tries; then it is given up on{% if cookiecutter.billing != "excluded" %}, and staff retry a store's from the admin's Store events{% endif %}.
            "MAX_ATTEMPTS": 50,
            "STRANDED_AFTER": timedelta(minutes=10),
        },
{%- if cookiecutter.billing != "excluded" %}
        "BILLING": {
            "BACKEND": BILLING_BACKENDS[one_of("BILLING__BACKEND", config.BILLING.BACKEND, BILLING_BACKENDS)],
            "OPTIONS": {"SECRETS": config.BILLING.WEBHOOK_SECRETS},
            "ENTITLEMENTS": pairs("BILLING__ENTITLEMENTS", config.BILLING.ENTITLEMENTS),
            "LEEWAY": timedelta(hours=config.BILLING.LEEWAY_HOURS),
            "PRODUCTS": lists("BILLING__PRODUCTS", config.BILLING.PRODUCTS),
            "PERIODS": pairs("BILLING__PERIODS", config.BILLING.PERIODS),
            "SUBSCRIPTION_MODEL": "billing.Subscription",
        },
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
        "EXPORTS": {
            "MODEL": "exports.DataExport",
            # Private already: every download goes through a view.
            "STORAGE": "default",
            # Asked each time: under `site`, staff may have changed them since the start.
            "EVERY": "apps.exports.periods.every",
            "KEEP_FOR": "apps.exports.periods.keep_for",
            # Since it was asked for, or a worker began it: past any wait in the queue, and the time a build is given.
            "GIVE_UP_AFTER": timedelta(hours=3),
            "BACKEND": "apps.exports.in_their_language.InTheirLanguage",
            "EXPORTED": "apps.exports.exported",
            "SECRET_FIELDS": ["apps.common.fields.encrypted.EncryptedField"],
        },
{%- endif %}
        "SCHEDULING": {
            "TASKS": "apps.scheduling.declarations",
            "TASK_MODEL": "scheduling.ScheduledTaskState",
            # Beat touches it every tick; the scheduler container's healthcheck reads its age.
            "HEARTBEAT": "/tmp/beat-heartbeat",
        },
        "TASKS": {
            "TASK_MODEL": "tasks.Task",
            "RUN_MODEL": "tasks.TaskRun",
            "DECLARATIONS": "apps.tasks.declared",
            "UNDECLARED": "when_useful",
{%- if cookiecutter.impersonation != "excluded" %}
            "STARTER": "apps.tasks.starters.starter",
{%- endif %}
            # Unless a task names its own.
            "MAY_SEE": "tasks:view:task_run",
            "MAY_CANCEL": "tasks:manage:task",
            "MAY_CONFIGURE": "tasks:manage:task",
            # Private already: every download goes through a view.
            "STORAGE": "default",
            # Longer than any task may take, so only one a stopped worker left.
            "LOST_AFTER": timedelta(hours=6),
        },
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": f"{PROJECT_NAME} API",
    "DESCRIPTION": {{ cookiecutter.description|tojson }},
    "VERSION": __version__,
    "COMPONENT_SPLIT_REQUEST": True,
    # A nullable choice is its enum or null, not a separate NullEnum every client has to name.
    "ENUM_ADD_EXPLICIT_BLANK_NULL_CHOICE": False,
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
{%- if cookiecutter.offline != "excluded" %}
        "isik.django.apps.sync.spectacular.add_sync_extensions",
{%- endif %}
    ],
    "SERVE_INCLUDE_SCHEMA": False,
    # The pages name each operation's permissions: x-permissions.
    "SWAGGER_UI_SETTINGS": {"deepLinking": True, "showExtensions": True},
    "REDOC_UI_SETTINGS": {"showExtensions": True},
    # Filled at startup by apps.common.enum_names.
    "ENUM_SUFFIX": "",
    "ENUM_NAME_OVERRIDES": {},
    # Labels differ per project; the values are the contract.
    "ENUM_GENERATE_CHOICE_DESCRIPTION": False,
}
# RabbitMQ's guest user is loopback-only, so real credentials are needed even locally.
CELERY_BROKER_URL = f"amqp://{config.BROKER.USER}:{config.BROKER.PASSWORD}@{config.BROKER.HOST}:{config.BROKER.PORT}//"
CELERY_RESULT_BACKEND = "django-db"
CELERY_WORKER_CONCURRENCY = config.WORKER.CONCURRENCY
# isik's: the declarations in apps/scheduling are beat's schedule, and staff pause or run them from the admin.
CELERY_BEAT_SCHEDULER = "isik.django.apps.scheduling.scheduler:Scheduler"
# How soon what staff change reaches beat, which reads their rows again this often.
CELERY_BEAT_MAX_LOOP_INTERVAL = 30

# EMAIL__BACKEND overrides DEBUG's choice: e2e needs the provider but DEBUG=false would force secure cookies.
{%- if cookiecutter.email == "smtp" %}
EMAIL_PROVIDER = "django.core.mail.backends.smtp.EmailBackend"
{%- endif %}
EMAIL_BACKEND = {
    "console": "django.core.mail.backends.console.EmailBackend",
    "{{ cookiecutter.email }}": EMAIL_PROVIDER,
}.get(config.EMAIL.BACKEND, "django.core.mail.backends.console.EmailBackend" if DEBUG else EMAIL_PROVIDER)
{%- if cookiecutter.email == "smtp" %}
EMAIL_HOST = config.EMAIL.SMTP.HOST
EMAIL_PORT = config.EMAIL.SMTP.PORT
EMAIL_HOST_USER = config.EMAIL.SMTP.USER
EMAIL_HOST_PASSWORD = config.EMAIL.SMTP.PASSWORD
EMAIL_USE_TLS = config.EMAIL.SMTP.USE_TLS
# Without one a mail host that drops packets holds the worker forever.
EMAIL_TIMEOUT = 10
{%- endif %}
DEFAULT_FROM_EMAIL = config.EMAIL.DEFAULT_FROM

if config.SENTRY.DSN:  # see pyproject.toml's coverage exclude_lines for why
    # Takes what sentry_sdk.init takes. Never call init itself: apps/common/logging/scrub.py is what scrubs.
    start_sentry(
        dsn=config.SENTRY.DSN,
        traces_sample_rate=float(config.SENTRY.TRACES_SAMPLE_RATE),
        debug=DEBUG,
        # Both halves: many commits share a version.
        release=f"{__version__}+{config.BUILD}",
    )
