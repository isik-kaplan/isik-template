"""People's photos: an upload drawn afresh, its file written once the save commits and deleted with its row."""

import io
from functools import partial

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils.translation import gettext as _
from PIL import Image, ImageOps

from apps.common.links import api_path
from apps.users import site_decides
from apps.users.models.profile_photo import ProfilePhoto


FORMATS = ("JPEG", "PNG", "WEBP")
MAXIMUM_BYTES = 10 * 1024 * 1024
# Fits a 24-megapixel phone photo; decoded, that is about 100 MB.
MAXIMUM_PIXELS = 25_000_000
SIDE = 512


def squared(upload):
    """The JPEG kept of `upload`: its middle, upright, on a canvas of its own, so nothing else the file held - where
    it was taken, a second file inside it - goes along. Refused unless the bytes are a picture of a size to decode."""
    if upload.size > MAXIMUM_BYTES:
        raise ValidationError(_("That picture is too big: 10 MB at most."), code="too_big")
    try:
        with Image.open(upload, formats=FORMATS) as image:
            # Read from its header: nothing is decoded yet.
            if image.width * image.height > MAXIMUM_PIXELS:
                raise Image.DecompressionBombError
            square = ImageOps.fit(ImageOps.exif_transpose(image).convert("RGBA"), (SIDE, SIDE))
    except Image.DecompressionBombError:
        raise ValidationError(
            _("That picture has too many pixels: 25 million at most."), code="too_many_pixels"
        ) from None
    # A damaged or hostile file fails in the decoder in more ways than Pillow names.
    except Exception:
        raise ValidationError(_("That isn't a JPEG, PNG or WebP picture."), code="not_an_image") from None
    canvas = Image.new("RGB", square.size, "white")
    canvas.paste(square, mask=square)
    drawn = io.BytesIO()
    canvas.save(drawn, "JPEG", quality=85)
    return drawn.getvalue()


@transaction.atomic
def set_photo(person, content):
    """Has `person` shown with `content`, in place of any photo before it."""
    remove_photo(person)
    photo = ProfilePhoto(user=person)
    photo.image = f"profile-photos/{photo.pk}.jpg"
    photo.save()
    # Only once it commits: a rollback after an earlier write would leave a file no row names.
    transaction.on_commit(partial(_store, photo, content))


def _store(photo, content):
    kept = ProfilePhoto.objects.filter(pk=photo.pk)
    try:
        photo.image.storage.save(photo.image.name, ContentFile(content))
    except Exception:
        kept.delete()
        raise
    # Replaced or deleted while it was being written, by a request that found no file to delete yet.
    if not kept.exists():
        photo.image.storage.delete(photo.image.name)


def remove_photo(person):
    ProfilePhoto.objects.filter(user=person).delete()


@receiver(post_delete, sender=ProfilePhoto)
def delete_file(sender, instance, **kwargs):
    """However the row went: replaced, removed, or with the account in either mode. Robust, so a storage that fails is
    logged and never keeps the photo replacing it from being written."""
    transaction.on_commit(partial(instance.image.storage.delete, instance.image.name), robust=True)


def photo_of(person):
    """Their photo while photos are on, else None."""
    return getattr(person, "photo", None) if site_decides.profile_photo() else None


def photo_path(person):
    """Where the API serves their photo, or None. Names the photo itself, so a browser may keep each one."""
    photo = photo_of(person)
    return None if photo is None else f"{api_path('users:profile-photos-photo', person.pk)}?v={photo.pk}"
