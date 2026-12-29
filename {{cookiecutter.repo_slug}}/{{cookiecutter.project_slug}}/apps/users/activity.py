"""What an account's activity log is made of: its own history, and that of the rows hanging off it."""

from django_filters import DateFilter, MultipleChoiceFilter
from drf_spectacular.utils import OpenApiParameter
from isik.django.drf.viewsets.history import HistoryStream
from rest_framework import serializers

{% if cookiecutter.impersonation != "excluded" %}from apps.impersonation.models import SupportSession
{% endif %}{% if cookiecutter.oauth_provider != "excluded" %}from apps.oauth_provider.models import Application
{% endif %}{% if cookiecutter.personal_access_tokens != "excluded" %}from apps.tokens.models import PersonalAccessToken
{% endif %}{% if cookiecutter.social_login != "excluded" %}from apps.users.models.recorded_connection import RecordedConnection
{% endif %}from apps.users.models.recorded_email import RecordedEmail
from apps.users.models.recorded_second_factor import RecordedSecondFactor
from apps.users.models.recorded_session import RecordedSession
from apps.users.models.user import User


# The columns whose changes the log lists. Naming one here is what shows it.


class ShownEmail(serializers.ModelSerializer):
    class Meta:
        model = RecordedEmail
        fields = ["verified", "primary"]
{%- if cookiecutter.personal_access_tokens != "excluded" %}


class ShownToken(serializers.ModelSerializer):
    class Meta:
        model = PersonalAccessToken
        fields = ["name"]
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}


class ShownApplication(serializers.ModelSerializer):
    class Meta:
        model = Application
        fields = ["name", "approval"]
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}


class ShownSupportSession(serializers.ModelSerializer):
    class Meta:
        model = SupportSession
        fields = ["ended_at"]
{%- endif %}


PARTS = {
    "email": HistoryStream(RecordedEmail, path="user", serializer=ShownEmail),
    "second_factor": HistoryStream(RecordedSecondFactor, path="user"),
{%- if cookiecutter.social_login != "excluded" %}
    "connection": HistoryStream(RecordedConnection, path="user"),
{%- endif %}
    "session": HistoryStream(RecordedSession, path="user"),
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    "token": HistoryStream(PersonalAccessToken, path="user", serializer=ShownToken),
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    "application": HistoryStream(Application, path="user", serializer=ShownApplication),
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    "support_session": HistoryStream(SupportSession, path="user", serializer=ShownSupportSession),
{%- endif %}
}

# The column of each that says which one it was, still there once the row is gone.
ABOUT = {
    "email": "email",
    "second_factor": "type",
{%- if cookiecutter.social_login != "excluded" %}
    "connection": "provider",
{%- endif %}
    "session": "user_agent",
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    "token": "name",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    "application": "name",
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    "support_session": "impersonator_label",
{%- endif %}
}


class AboutSerializer(serializers.Serializer):
    """One thing that happened to an account, or to something of its: an address, a token, a session."""

    about = serializers.SerializerMethodField(
        help_text="Which one it was: an address, a kind of second factor, a provider, a browser, or a name. Null "
        "for the account itself."
    )

    def get_about(self, event) -> str | None:
        column = self.context["about_columns"].get(event.pgh_model)
        return None if column is None else event.pgh_data[column]


def about_columns(view):
    """`ABOUT`, by how a row names its part."""
    labels = view.history_stream_labels()
    return {labels[part]: column for part, column in ABOUT.items()}


# Said here, or the schema has the filter take one.
PART = OpenApiParameter("part", str, many=True, enum=["user", *PARTS])


class SeveralParts(MultipleChoiceFilter):
    """Rows of any of the parts asked for."""

    def filter(self, queryset, value):
        if not value:
            return queryset
        models = {"user": User, **{part: stream.model for part, stream in PARTS.items()}}
        return queryset.filter(pgh_model__in=[models[part].pgh_event_model._meta.label for part in value])


FILTERS = {
    # Whole days, the last one included, as a person picks them; created_after and created_before are moments.
    "happened_from": DateFilter(field_name="pgh_created_at", lookup_expr="date__gte"),
    "happened_until": DateFilter(field_name="pgh_created_at", lookup_expr="date__lte"),
    "part": SeveralParts(choices=[(part, part) for part in ("user", *PARTS)]),
}
