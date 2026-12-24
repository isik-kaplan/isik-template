from rest_framework import serializers

from apps.users.age import MISSING, TOO_YOUNG, refusal
from apps.users.site_decides import minimum_age


class AgeAnswerSerializer(serializers.Serializer):
    """The signed-in person's birth date, judged and never kept."""

    birth_date = serializers.CharField(
        help_text="YYYY-MM-DD.", error_messages={"required": MISSING[0], "blank": MISSING[0], "null": MISSING[0]}
    )
    time_zone = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Their device's time zone, such as Europe/Istanbul, for what day it is there. Without one, a "
        "birthday counts once it has come everywhere.",
    )

    def validate(self, attrs):
        """`too_young` is an answer, not an error; a date that is no birth date is asked for again."""
        refused = refusal(attrs["birth_date"], minimum_age(), attrs.get("time_zone"))
        if refused is not None and refused is not TOO_YOUNG:
            message, code = refused
            raise serializers.ValidationError({"birth_date": [serializers.ErrorDetail(message, code=code)]})
        return {"too_young": refused is TOO_YOUNG}
