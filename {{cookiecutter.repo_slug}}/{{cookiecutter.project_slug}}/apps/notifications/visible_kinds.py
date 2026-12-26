{% set apps = cookiecutter.oauth_provider != "excluded" -%}
{% set tokens = cookiecutter.personal_access_tokens != "excluded" -%}
{% set billing = cookiecutter.billing != "excluded" -%}
{% if tokens or billing -%}
from django.conf import settings
{% endif -%}
from isik.django.apps.notifications.kinds import Source

from apps.notifications.kinds import (
{%- if apps %}
    APPLICATION_KINDS,
{%- endif %}
{%- if billing %}
    BILLING_KINDS,
{%- endif %}
    INACTIVITY_WARNING,
{%- if cookiecutter.legal_documents != "excluded" %}
    NEW_LEGAL_VERSION,
{%- endif %}
    ONE_OFF_FORCED,
{%- if apps %}
    REVIEWER_KINDS,
{%- endif %}
{%- if tokens %}
    TOKEN_CREATED,
    TOKEN_REVOKED,
{%- endif %}
)
from apps.notifications.models import NoticeKindPolicy
from apps.users.site_decides import delete_inactive{% if apps %}, oauth_provider_mode{% endif %}


def visible_kinds(request):
    """A recorded mail is a record of allauth's sending, not something anybody chooses or reads in the inbox.
{%- if apps %} The
    reviewers' kinds are only ever sent to superusers, and the applications' to nobody while there are none.
{%- endif %}
{%- if tokens %} Tokens'
    kinds go with tokens switched off.
{%- endif %}
{%- if billing %}
    Billing's go with billing switched off.
{%- endif %}
    The warning before an unused account is deleted goes while none are."""
    kinds = set(NoticeKindPolicy.objects.exclude(source=Source.RECORDED).values_list("name", flat=True))
    # Always sent, with nothing to choose about it.
    kinds -= {ONE_OFF_FORCED}
    if not delete_inactive():
        kinds -= {INACTIVITY_WARNING}
{%- if cookiecutter.legal_documents != "excluded" %}
    # A service mail, with nothing to choose about it.
    kinds -= {NEW_LEGAL_VERSION}
{%- endif %}
{%- if apps %}
    if oauth_provider_mode() == "off":
        kinds -= APPLICATION_KINDS
{%- endif %}
{%- if tokens %}
    if not settings.PERSONAL_ACCESS_TOKENS_ENABLED:
        kinds -= {TOKEN_CREATED, TOKEN_REVOKED}
{%- endif %}
{%- if billing %}
    if not settings.BILLING_ENABLED:
        kinds -= BILLING_KINDS
{%- endif %}
    return kinds{% if apps %} if request.user.is_superuser else kinds - REVIEWER_KINDS{% endif %}
