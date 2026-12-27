from django.db import transaction
from django.utils.translation import gettext_lazy as _
from isik.django.apps.permissions.rows import names_of, rows_named
from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.api.serializers.acceptance import AcceptanceSerializer
{%- endif %}
from apps.users.api.serializers.user_label import UserLabelSerializer
from apps.users.granting import refuse_a_grant_beyond_the_giver, refuse_a_grant_that_can_never_apply
from apps.users.models.group import Group
from apps.users.models.group_permission import GroupPermission
from apps.users.models.label import Label
from apps.users.models.user import User
from apps.users.permissions import VOCABULARY
{%- if cookiecutter.profile_photo != "excluded" %}
from apps.users.profile_photo import photo_path
{%- endif %}


class ManagedUserSerializer(BaseModelSerializer):
    """Somebody's account as an account manager sees it: identity read-only, access editable."""

    exempt_from_registry = SerializerRegistryExemption(
        reason="A second serializer over User, for whoever manages accounts rather than the person themselves."
    )

    permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=sorted(VOCABULARY.by_name)),
        required=False,
        help_text="What they were granted, as permission names - not what that implies.",
    )
{%- if cookiecutter.legal_documents != "excluded" %}
    acceptances = AcceptanceSerializer(many=True, read_only=True, help_text="The legal documents they agreed to.")
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
    photo = serializers.SerializerMethodField(
        help_text="Their photo's path on the API's own origin, or null: they have none, or photos are off."
    )
{%- endif %}
    email_confirmed = serializers.SerializerMethodField(help_text="Whether they proved the address is theirs.")
    email_refused_at = serializers.DateTimeField(
        read_only=True,
        allow_null=True,
        default=None,
        help_text="When mail to their address was last refused, while our notices skip it for that; else null.",
    )
    email_refused_reason = serializers.CharField(
        read_only=True, allow_null=True, default=None, help_text="What the mail server said then, in its own words."
    )
    groups = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Group.objects.all(),
        required=False,
        help_text="The groups they are in, whose permissions they hold too.",
    )

    labels = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Label.objects.all(),
        required=False,
        help_text="The labels on their account, which change nothing about it.",
    )
    labellings = UserLabelSerializer(many=True, read_only=True, help_text="The same labels, each with who and why.")

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "email_confirmed",
            "email_refused_at",
            "email_refused_reason",
{%- if cookiecutter.phone != "excluded" %}
            "phone",
            "phone_verified",
{%- endif %}
            "first_name",
            "last_name",
{%- if cookiecutter.profile_photo != "excluded" %}
            "photo",
{%- endif %}
            "language",
            "is_active",
            "is_staff",
            "is_superuser",
            "permissions",
            "groups",
            "labels",
            "labellings",
            "last_login",
            "last_used_on",
            "age_checked_on",
            "age_checked_against",
            "age_asked_from",
{%- if cookiecutter.legal_documents != "excluded" %}
            "acceptances",
{%- endif %}
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "username",
            "email",
{%- if cookiecutter.phone != "excluded" %}
            "phone",
            "phone_verified",
{%- endif %}
            "first_name",
            "last_name",
            "language",
            "last_login",
        ]
        extra_kwargs = {
            "is_active": {"help_text": "Whether they may sign in at all."},
            "is_staff": {"help_text": "Whether they may sign in to the admin, and read everybody's account."},
            "is_superuser": {"help_text": "Whether they may do everything, without being granted anything."},
        }

{%- if cookiecutter.profile_photo != "excluded" %}

    def get_photo(self, user) -> str | None:
        return photo_path(user)
{%- endif %}

    def get_email_confirmed(self, user) -> bool:
        # Over the prefetched rows: a filter here would query once for each person listed.
        return any(address.primary and address.verified for address in user.emailaddress_set.all())

    def to_representation(self, user):
        return {**super().to_representation(user), "permissions": names_of(user.user_permissions)}

    def validate(self, attrs):
        attrs = super().validate(attrs)
        actor = self.context["request"].user
        user = self.instance
        if user.pk == actor.pk:
            raise serializers.ValidationError(_("Somebody else changes what you may do."))
        if user.is_superuser and not actor.is_superuser:
            raise serializers.ValidationError(_("Only a superuser changes a superuser's account."))
        granted = set(names_of(user.user_permissions))
        added = set(attrs.get("permissions", granted)) - granted
        joined = set(attrs.get("groups", ())) - set(user.groups.all())
        # Joining a group grants whatever it gives.
        given = GroupPermission.objects.filter(group__in=joined).values_list("permission__codename", flat=True)
        # Only a raise is a grant; lowering is users:manage:user's business.
        refuse_a_grant_beyond_the_giver(
            actor,
            raising_is_staff=attrs.get("is_staff") is True and not user.is_staff,
            raising_is_superuser=attrs.get("is_superuser") is True and not user.is_superuser,
            permissions=added | set(given),
        )
        refuse_a_grant_that_can_never_apply(attrs.get("is_staff", user.is_staff), added)
        return attrs

    @transaction.atomic
    def update(self, user, validated_data):
        names = validated_data.pop("permissions", None)
        labels = validated_data.pop("labels", None)
        user = super().update(user, validated_data)
        if names is not None:
            user.user_permissions.set(rows_named(names))
        if labels is not None:
            user.labels.set(labels, through_defaults={"added_by": self.context["request"].user})
        return user
