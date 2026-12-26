from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework.exceptions import ErrorDetail

from apps.common.api.serializers import BaseModelSerializer
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.api.serializers.impersonator import ImpersonatorSerializer
{%- endif %}
from apps.users.api.serializers.second_factor import SecondFactorSerializer
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import impersonator_pk
{%- endif %}
from apps.users.models.user import User
from apps.users.names import NAMES, NameRequirement{% if cookiecutter.impersonation != "excluded" %}, label{% endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
from apps.users.profile_photo import photo_path
{%- endif %}
from apps.users.second_factor_requirement import requirement
from apps.users.site_decides import (
{%- if cookiecutter.oauth_provider != "excluded" %}
    oauth_provider_mode,
{%- endif %}
    offered_languages,
{%- if cookiecutter.offline != "excluded" %}
    offline,
    offline_days,
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
    profile_photo,
{%- endif %}
    self_deletion,
)


class UserSerializer(BaseModelSerializer):
    """The signed-in person, as they see and edit themselves; nobody changes their own rank or permissions."""

    permissions = serializers.SerializerMethodField(
        help_text="Everything they may do, as permission names - what was granted and what that implies."
    )
    second_factor = serializers.SerializerMethodField(
        help_text="Whether they must have a second factor, from when, and whether they have one."
    )
    self_deletion = serializers.SerializerMethodField(
        help_text="Whether they may ask for their own account to be deleted here (ACCOUNTS__SELF_DELETION)."
    )
{%- if cookiecutter.profile_photo != "excluded" %}
    photo = serializers.SerializerMethodField(
        help_text="Their photo's path on the API's own origin, or null: they have none, or photos are off."
    )
    photos_on = serializers.SerializerMethodField(
        help_text="Whether people may have a photo here (ACCOUNTS__PROFILE_PHOTO)."
    )
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    offline_days = serializers.SerializerMethodField(
        help_text="Days their device may keep a copy to work offline, or null while that is off (OFFLINE__ENABLED)."
    )
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    applications_on = serializers.SerializerMethodField(
        help_text="Whether other apps sign people in here (OAUTH_PROVIDER__MODE isn't off)."
    )
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    impersonated_by = serializers.SerializerMethodField(
        help_text="Who from support is signed in as them right now, or null - what the web app's banner names."
    )
{%- endif %}

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
{%- if cookiecutter.profile_photo != "excluded" %}
            "photo",
{%- endif %}
            "language",
            "is_staff",
            "is_superuser",
            "permissions",
            "second_factor",
            "self_deletion",
{%- if cookiecutter.profile_photo != "excluded" %}
            "photos_on",
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
            "offline_days",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
            "applications_on",
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
            "impersonated_by",
{%- endif %}
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["is_staff", "is_superuser"]
        create_only_fields = ["email"]

    def get_extra_kwargs(self):
        kwargs = super().get_extra_kwargs()
        # A handle is chosen once: at signup, or later by somebody who had none.
        if getattr(self.instance, "username", None):
            kwargs.setdefault("username", {})["read_only"] = True
        return kwargs

    def validate(self, attrs):
        given = {name: attrs[name] for name in NAMES if name in attrs}
        refused = NameRequirement.current().refusals(given)
        if refused:
            raise serializers.ValidationError(
                {name: [ErrorDetail(message, code=code)] for name, (message, code) in refused.items()}
            )
        return super().validate(attrs)

    def validate_language(self, language):
        # The catalog may hold more than is offered; blank still means following the browser.
        if language and language not in offered_languages():
            raise serializers.ValidationError(_("That language is not offered here."), code="invalid_choice")
        return language

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_permissions(self, user):
        return sorted(user.get_all_permissions())

    @extend_schema_field(SecondFactorSerializer)
    def get_second_factor(self, user):
        return SecondFactorSerializer(requirement(user)).data

    # Asked of the server rather than the clients' builds, so a change in the site settings reaches them at once.
    def get_self_deletion(self, user) -> bool:
        return self_deletion()
{%- if cookiecutter.profile_photo != "excluded" %}

    def get_photo(self, user) -> str | None:
        return photo_path(user)

    def get_photos_on(self, user) -> bool:
        return profile_photo()
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}

    def get_offline_days(self, user) -> int | None:
        return offline_days() if offline() else None
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}

    def get_applications_on(self, user) -> bool:
        return oauth_provider_mode() != "off"
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}

    @extend_schema_field(ImpersonatorSerializer(allow_null=True))
    def get_impersonated_by(self, user):
        request = self.context.get("request")
        real = None if request is None else impersonator_pk(request)
        if real is None:
            return None
        impersonator = User.objects.filter(pk=real).first()
        return None if impersonator is None else {"id": str(impersonator.pk), "label": label(impersonator)}
{%- endif %}
