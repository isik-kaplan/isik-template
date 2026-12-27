from django.conf import settings as django_settings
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

    offered_languages = serializers.ListField(
        child=serializers.CharField(),
        allow_null=True,
        required=False,
        help_text="Codes people may see and pick, the default among them; null offers every one.",
    )
    languages = serializers.SerializerMethodField()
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
            "app_session_days",
            "offered_languages",
            "languages",
{%- if cookiecutter.profile_photo != "excluded" %}
            "profile_photo",
{%- endif %}
            "delete_inactive",
            "inactive_after_days",
            "inactive_warning_days",
            "minimum_age",
            "store_age_check",
            "refuse_temporary_emails",
            "unclear_bounces",
{%- if cookiecutter.data_export != "excluded" %}
            "data_export",
            "data_export_every_days",
            "data_export_keep_days",
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
            "people_export",
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
            "offline",
            "offline_days",
{%- endif %}
            "fixed",
            "mail_the_people_signed_out",
            "signed_out",
            "created_at",
            "updated_at",
        ]

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_languages(self, settings):
        """Every language this build ships, the ones to offer chosen from."""
        return [code for code, _ in django_settings.LANGUAGES]

    @extend_schema_field(FixedSettingsSerializer)
    def get_fixed(self, settings):
        return FixedSettingsSerializer(self._fixed()).data

    def _fixed(self):
        found = fixed()
{%- if cookiecutter.oauth_provider == "excluded" %}
        found.pop("oauth_provider_mode")
{%- endif %}
{%- if cookiecutter.profile_photo == "excluded" %}
        found.pop("profile_photo")
{%- endif %}
{%- if cookiecutter.data_export == "excluded" %}
        for name in ("data_export", "data_export_every_days", "data_export_keep_days"):
            found.pop(name)
{%- endif %}
{%- if cookiecutter.people_export == "excluded" %}
        found.pop("people_export")
{%- endif %}
{%- if cookiecutter.offline == "excluded" %}
        for name in ("offline", "offline_days"):
            found.pop(name)
{%- endif %}
        return found

    def validate(self, attrs):
        # A field the environment fixes would be saved and never read: refused, so nobody thinks it took.
        refused = {name: _("Set in the server configuration.") for name in attrs if self._fixed().get(name) is not None}
        if refused:
            raise serializers.ValidationError(refused)
        return attrs

    def validate_offered_languages(self, codes):
        if codes is None:
            return None
        catalog = [code for code, _ in django_settings.LANGUAGES]
        unknown = [code for code in codes if code not in catalog]
        if unknown:
            raise serializers.ValidationError(
                _("This build has no catalog for %(codes)s.") % {"codes": ", ".join(unknown)}
            )
        if django_settings.LANGUAGE_CODE not in codes:
            raise serializers.ValidationError(_("The default language is always offered: everything falls back to it."))
        return [code for code in catalog if code in codes]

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
