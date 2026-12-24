from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers


class AgeAskingSerializer(serializers.Serializer):
    """How many people with an account would be asked for their birth date, and the day staff chose for it."""

    minimum_age = serializers.IntegerField(read_only=True, help_text="The youngest age for an account; 0 asks nobody.")
    people = serializers.IntegerField(
        read_only=True, help_text="Accounts that don't show their person has reached that age."
    )
    day = serializers.DateField(
        allow_null=True,
        help_text="From this day those accounts wait for a birth date; until then their people see a notice. Null: "
        "they aren't asked.",
    )

    def validate_day(self, day):
        if day is not None and day < timezone.localdate():
            raise serializers.ValidationError(_("Pick today or a later day."), code="past")
        return day
