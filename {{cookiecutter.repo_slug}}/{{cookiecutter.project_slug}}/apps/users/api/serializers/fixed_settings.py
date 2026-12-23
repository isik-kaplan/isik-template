from rest_framework import serializers


class FixedSettingsSerializer(serializers.Serializer):
    """What the environment fixes, by field: its value there, or null where the admin decides."""

    mfa_required = serializers.CharField(allow_null=True)
    mfa_required_from = serializers.CharField(allow_null=True, help_text="YYYY-MM-DD, or empty for at once.")
    mfa_pause_tokens = serializers.BooleanField(allow_null=True)
    self_deletion = serializers.BooleanField(allow_null=True)
    deletion_after_days = serializers.IntegerField(allow_null=True)
{%- if cookiecutter.oauth_provider != "excluded" %}
    oauth_provider_mode = serializers.CharField(allow_null=True)
{%- endif %}
    app_session_days = serializers.IntegerField(allow_null=True, help_text="0 for until they sign out.")
    offered_languages = serializers.ListField(child=serializers.CharField(), allow_null=True)
