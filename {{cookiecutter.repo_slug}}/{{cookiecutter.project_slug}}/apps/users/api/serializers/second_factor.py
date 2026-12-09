from rest_framework import serializers

from apps.users.second_factor_requirement import POLICY, SETTING


class SecondFactorSerializer(serializers.Serializer):
    """Whether somebody must have a second factor, from when, and whether they have one."""

    required = serializers.BooleanField(
        read_only=True,
        help_text="Whether they must have a TOTP authenticator or a passkey, now or from `required_from`.",
    )
    required_from = serializers.DateField(
        read_only=True,
        allow_null=True,
        help_text="The day it starts to be required, while that is still ahead; null once it applies, or if it never "
        "does.",
    )
    reason = serializers.ChoiceField(
        choices=[(POLICY, "Policy"), (SETTING, "Setting")],
        read_only=True,
        allow_null=True,
        help_text="Why it is required: `policy` is the site's rule (MFA__REQUIRED), `setting` their own "
        "two_factor_required (which staff may force). Null when it isn't.",
    )
    has = serializers.BooleanField(
        read_only=True,
        help_text="Whether they have a TOTP authenticator or a passkey. Recovery codes alone don't count.",
    )
