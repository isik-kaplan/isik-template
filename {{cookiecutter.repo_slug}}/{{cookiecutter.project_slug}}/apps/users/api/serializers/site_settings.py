from django.db import transaction
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.users.api.serializers.fixed_settings import FixedSettingsSerializer
from apps.users.login_policy import sweep
from apps.users.models.site_settings import SiteSettings
from apps.users.site_decides import fixed
from apps.users.tasks.logins_closed import tell_the_people_a_rung_signed_out


class SiteSettingsSerializer(BaseModelSerializer):
    """The site-wide settings: who may sign in and sign up, and whatever else the environment hands to the admin by
    saying `site`."""

    # Per change, not stored: during a breach you do not want to mail the account you just cut off.
    mail_the_people_signed_out = serializers.BooleanField(
        write_only=True,
        default=False,
        help_text="Whether to email the people a raised ladder signs out; leave it off during a breach.",
    )
    signed_out = serializers.IntegerField(
        read_only=True,
        allow_null=True,
        help_text="How many sessions this change ended; null outside the answer to a change.",
    )

    fixed = serializers.SerializerMethodField()

    class Meta:
        model = SiteSettings
        fields = [
            "login_policy",
            "signup_policy",
            "mfa_required",
            "mfa_required_from",
            "mfa_pause_tokens",
            "self_deletion",
            "deletion_after_days",
{%- if cookiecutter.oauth_provider != "excluded" %}
            "oauth_provider_mode",
{%- endif %}
            "fixed",
            "mail_the_people_signed_out",
            "signed_out",
            "created_at",
            "updated_at",
        ]

    @extend_schema_field(FixedSettingsSerializer)
    def get_fixed(self, settings):
        return FixedSettingsSerializer(self._fixed()).data

    def _fixed(self):
        found = fixed()
{%- if cookiecutter.oauth_provider == "excluded" %}
        found.pop("oauth_provider_mode")
{%- endif %}
        return found

    def validate(self, attrs):
        # A field the environment fixes would be saved and never read: refused, so nobody thinks it took.
        refused = {name: _("Set in the server configuration.") for name in attrs if self._fixed().get(name) is not None}
        if refused:
            raise serializers.ValidationError(refused)
        return attrs

    def validate_login_policy(self, policy):
        if policy == SiteSettings.LoginPolicy.SUPERUSERS and not self.context["request"].user.is_superuser:
            raise serializers.ValidationError(_("Only a superuser may shut out everybody but superusers."))
        return policy
{%- if cookiecutter.invitations == "excluded" %}

    def validate_signup_policy(self, policy):
        # Generated without invitations, nobody could ever carry one in.
        if policy == SiteSettings.SignupPolicy.INVITATIONS:
            raise serializers.ValidationError(_("This project has no invitations to let anybody in with."))
        return policy
{%- endif %}

    @transaction.atomic
    def update(self, settings, validated_data):
        mail = validated_data.pop("mail_the_people_signed_out")
        moved = validated_data.get("login_policy", settings.login_policy) != settings.login_policy
        settings = super().update(settings, validated_data)
        settings.signed_out = sweep(settings.login_policy) if moved else 0
        if settings.signed_out and mail:
            tell_the_people_a_rung_signed_out.delay()
        return settings
