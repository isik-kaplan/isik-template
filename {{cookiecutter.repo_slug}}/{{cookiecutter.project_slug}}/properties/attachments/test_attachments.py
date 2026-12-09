"""Whatever an upload claims to be, the shared library takes an image a browser shows under its limit, or refuses it."""

import dataclasses
import io

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.attachments.libraries import libraries
from PIL import Image

from apps.attachments import tasks
from apps.common.libraries import SHARED
from apps.common.links import api_path
from apps.users.models.user import User
from apps.users.permissions import Permission


pytestmark = pytest.mark.django_db


def _image(format):
    data = io.BytesIO()
    Image.new("RGB", (2, 2), "red").save(data, format)
    return data.getvalue()


@pytest.fixture
def writer(client, db):
    person = User.objects.create_user(email="writer@example.test", username="writer", is_staff=True)
    person.user_permissions.add(PermissionRow.objects.get(codename=Permission.ATTACHMENTS_MANAGE_ATTACHMENT))
    client.force_login(person)
    return client


# Bytes Pillow can't read at all, pinned: the one draw where no format is found.
@example(format="none", claimed="image/png", limit=10**6)
@example(format="PNG", claimed="text/plain", limit=10**6)
@given(
    format=st.sampled_from(["PNG", "JPEG", "TIFF", "BMP", "none"]),
    claimed=st.sampled_from(["image/png", "image/svg+xml", "text/plain"]),
    limit=st.sampled_from([10, 10**6]),
)
def test_an_upload_is_an_image_a_browser_shows_under_the_limit_or_refused(writer, format, claimed, limit):
    with transaction.atomic():
        before = libraries[SHARED.key]
        libraries[SHARED.key] = dataclasses.replace(SHARED, max_size=limit)
        try:
            data = b"<svg xmlns='http://www.w3.org/2000/svg'/>" if format == "none" else _image(format)
            upload = SimpleUploadedFile("x.png", data, content_type=claimed)
            # No field: the upload goes where the view keeps files nothing names a field for.
            response = writer.post(
                api_path("attachments:attachments-list"), {"file": upload, "libraries": [SHARED.key]}
            )
        finally:
            libraries[SHARED.key] = before

        assert response.status_code == (201 if format in ("PNG", "JPEG") and limit > 10 else 400)
        if response.status_code == 201:
            assert response.json()["content_type"] == f"image/{format.lower()}"
        transaction.set_rollback(True)


def test_the_sweep_leaves_how_soon_to_the_libraries(monkeypatch):
    swept = []
    monkeypatch.setattr(tasks, "sweep_unused_attachments", lambda: swept.append(True))

    tasks.sweep_attachments()

    assert swept == [True]
