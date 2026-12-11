import io

from PIL import Image

from apps.attachments.images import image_type


def test_an_image_is_named_by_its_bytes_and_left_rewound_for_storing():
    upload = io.BytesIO()
    Image.new("RGB", (1, 1)).save(upload, format="PNG")

    assert image_type(upload) == "image/png"
    assert upload.tell() == 0


def test_anything_else_is_none_and_left_rewound_too():
    upload = io.BytesIO(b"not an image")
    upload.seek(3)

    assert image_type(upload) is None
    assert upload.tell() == 0
