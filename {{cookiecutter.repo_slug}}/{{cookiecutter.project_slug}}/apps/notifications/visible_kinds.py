{% set apps = cookiecutter.oauth_provider != "excluded" -%}
{% set tokens = cookiecutter.personal_access_tokens != "excluded" -%}
{% if tokens -%}
from django.conf import settings
{% endif -%}
from isik.django.apps.notifications.kinds import Source

{% if apps or tokens -%}
from apps.notifications.kinds import {{ ", ".join(([] if not apps else ["APPLICATION_KINDS", "REVIEWER_KINDS"]) + ([] if not tokens else ["TOKEN_CREATED", "TOKEN_REVOKED"])) }}
{% endif -%}
from apps.notifications.models import NoticeKindPolicy
{%- if apps %}
from apps.users.site_decides import oauth_provider_mode
{%- endif %}


def visible_kinds(request):
    """A recorded mail is a record of allauth's sending, not something anybody chooses or reads in the inbox.
{%- if apps %} The
    reviewers' kinds are only ever sent to superusers, and the applications' to nobody while there are none.
{%- endif %}
{%- if tokens %} Tokens'
    kinds go with tokens switched off.
{%- endif %}"""
    kinds = set(NoticeKindPolicy.objects.exclude(source=Source.RECORDED).values_list("name", flat=True))
{%- if apps %}
    if oauth_provider_mode() == "off":
        kinds -= APPLICATION_KINDS
{%- endif %}
{%- if tokens %}
    if not settings.PERSONAL_ACCESS_TOKENS_ENABLED:
        kinds -= {TOKEN_CREATED, TOKEN_REVOKED}
{%- endif %}
    return kinds{% if apps %} if request.user.is_superuser else kinds - REVIEWER_KINDS{% endif %}
