"""What a notification is about, broadly: what the inbox is narrowed by, as there are too many kinds to choose from."""

from enum import StrEnum

from django.db.models import Q

from apps.notifications import kinds


class Topic(StrEnum):
    SECURITY = "security"
{%- if cookiecutter.oauth_provider != "excluded" %}
    APPLICATIONS = "applications"
{%- endif %}
{%- if cookiecutter.data_export != "excluded" or cookiecutter.people_export != "excluded" %}
    DOWNLOADS = "downloads"
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    BILLING = "billing"
{%- endif %}
    ANNOUNCEMENTS = "announcements"
    # A kind no topic below names.
    OTHER = "other"


KINDS = {
    Topic.SECURITY: {
        kinds.ACCOUNT_CHANGED,
        kinds.DELETION_CANCELLED,
        kinds.NOTIFICATION_SETTINGS_FORCED,
        kinds.SECOND_FACTOR_REMINDER,
        kinds.SECOND_FACTOR_RESET,
        kinds.SIGNED_OUT_BY_POLICY,
{%- if cookiecutter.impersonation != "excluded" %}
        kinds.SUPPORT_SESSION_STARTED,
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        kinds.TOKEN_CREATED,
        kinds.TOKEN_REVOKED,
{%- endif %}
    },
{%- if cookiecutter.oauth_provider != "excluded" %}
    Topic.APPLICATIONS: kinds.APPLICATION_KINDS,
{%- endif %}
{%- if cookiecutter.data_export != "excluded" or cookiecutter.people_export != "excluded" %}
    Topic.DOWNLOADS: {
{%- if cookiecutter.data_export != "excluded" %}
        kinds.DATA_EXPORT,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
        kinds.PEOPLE_EXPORT,
{%- endif %}
    },
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    Topic.BILLING: kinds.BILLING_KINDS,
{%- endif %}
    Topic.ANNOUNCEMENTS: {kinds.ONE_OFF, kinds.ONE_OFF_FORCED, kinds.ONE_OFF_MARKETING},
}
TOPICS = {kind: topic for topic, named in KINDS.items() for kind in named}


def topic_of(kind):
    return TOPICS.get(kind, Topic.OTHER)


def about(items, topics):
    """Those of `items` that are about any of `topics`."""
    wanted = Q(kind__name__in=[kind for topic in topics for kind in KINDS.get(topic, ())])
    if Topic.OTHER in topics:
        wanted |= ~Q(kind__name__in=TOPICS)
    return items.filter(wanted)
