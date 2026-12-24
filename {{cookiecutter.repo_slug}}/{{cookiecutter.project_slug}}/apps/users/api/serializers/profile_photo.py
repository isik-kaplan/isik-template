from rest_framework import serializers

from apps.users.profile_photo import squared


class ProfilePhotoSerializer(serializers.Serializer):
    """An uploaded photo, checked by what its bytes are and drawn afresh."""

    photo = serializers.FileField(help_text="A JPEG, PNG or WebP picture of 10 MB at most; it is cropped to a square.")

    def validate_photo(self, upload):
        return squared(upload)
