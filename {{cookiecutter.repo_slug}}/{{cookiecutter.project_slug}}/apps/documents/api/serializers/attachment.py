from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from apps.common.models.attachment import Attachment


# What an image in a legal document may be, by what Pillow reads it as rather than what the upload claims: what every
# browser shows, and none that runs script, as SVG can.
IMAGE_TYPES = {"PNG": "image/png", "JPEG": "image/jpeg", "GIF": "image/gif", "WEBP": "image/webp"}
MAXIMUM_SIZE = 10 * 1024 * 1024


class AttachmentSerializer(serializers.ModelSerializer):
    """An image a document shows, stored once however many show it."""

    file = serializers.ImageField(write_only=True, help_text="The image, at most 10 MB: PNG, JPEG, GIF or WebP.")

    class Meta:
        model = Attachment
        fields = ["id", "file", "content_type", "size", "created_at"]
        read_only_fields = ["content_type", "size", "created_at"]

    def validate_file(self, file):
        # ImageField has opened it already, so `image.format` is what the bytes are.
        if file.image.format not in IMAGE_TYPES:
            raise serializers.ValidationError(_("Only a PNG, JPEG, GIF or WebP image can go in a document."))
        if file.size > MAXIMUM_SIZE:
            raise serializers.ValidationError(_("An image can be at most 10 MB."))
        return file
