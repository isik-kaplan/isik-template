from PIL import Image, UnidentifiedImageError


# Pillow's name for each format the libraries take, as the media type the file is stored as.
IMAGE_TYPES = {"PNG": "image/png", "JPEG": "image/jpeg", "GIF": "image/gif", "WEBP": "image/webp"}


def image_type(upload):
    """The media type Pillow reads `upload` as, or None for anything that isn't one of the images above."""
    try:
        with Image.open(upload) as image:
            found = IMAGE_TYPES.get(image.format)
    except (UnidentifiedImageError, OSError):
        found = None
    upload.seek(0)
    return found
