"""Images a document shows: uploaded by the permission's holders, seen by anyone once a published text shows one."""

import io

import pytest
from PIL import Image

from apps.common.links import api_path
from apps.common.models.attachment import Attachment
from apps.documents.api.serializers import attachment as attachment_serializer
from apps.documents.tests.conftest import published
from conftest import versioned


ATTACHMENTS = api_path("documents:attachments-list")


def _image(name="dot.png", kind="PNG"):
    data = io.BytesIO()
    Image.new("RGB", (2, 2), "red").save(data, kind)
    data.seek(0)
    data.name = name
    return data


def _upload(client, file):
    return client.post(ATTACHMENTS, {"file": file})


def _shown(attachment_id):
    return {
        "format": "tiptap",
        "doc": {"type": "doc", "content": [{"type": "image", "attrs": {"src": None, "attachment": attachment_id}}]},
    }


@pytest.mark.django_db
def test_the_permissions_holder_uploads_an_image_once_however_often_it_is_sent(client, writer):
    first = _upload(client, _image())
    second = _upload(client, _image())

    assert first.status_code == 201
    assert first.json()["content_type"] == "image/png"
    assert second.json()["id"] == first.json()["id"]
    assert Attachment.objects.count() == 1


@pytest.mark.django_db
def test_only_an_image_every_browser_shows_is_taken(client, writer):
    response = _upload(client, _image("dot.tiff", "TIFF"))

    assert response.status_code == 400
    assert response.json()["file"] == [
        {"message": "Only a PNG, JPEG, GIF or WebP image can go in a document.", "code": "invalid"}
    ]


@pytest.mark.django_db
def test_what_the_bytes_are_decides_not_what_the_upload_claims(client, writer):
    response = _upload(client, _image("dot.png", "TIFF"))

    assert response.status_code == 400


@pytest.mark.django_db
def test_an_image_is_stored_as_what_its_bytes_are_not_what_its_name_claims(client, writer):
    response = _upload(client, _image("dot.jpg", "PNG"))

    assert response.json()["content_type"] == "image/png"


@pytest.mark.django_db
def test_an_image_at_the_limit_itself_is_taken(client, writer, monkeypatch):
    image = _image()
    monkeypatch.setattr(attachment_serializer, "MAXIMUM_SIZE", len(image.getvalue()))

    assert _upload(client, image).status_code == 201


@pytest.mark.django_db
def test_an_image_over_the_limit_is_refused(client, writer, monkeypatch):
    monkeypatch.setattr(attachment_serializer, "MAXIMUM_SIZE", 10)

    assert _upload(client, _image()).json()["file"] == [
        {"message": "An image can be at most 10 MB.", "code": "invalid"}
    ]


@pytest.mark.django_db
def test_staff_without_the_permission_upload_nothing(client, looking):
    assert _upload(client, _image()).status_code == 403


@pytest.mark.django_db
def test_an_image_only_a_draft_shows_is_staffs_alone_to_see(client, writer):
    attachment_id = _upload(client, _image()).json()["id"]
    draft = published().new_draft()
    text = draft.texts.get()
    client.patch(
        api_path("documents:document-texts-detail", text.pk),
        {"body": _shown(attachment_id)},
        content_type="application/json",
        headers=versioned(text),
    )

    seen = client.get(api_path("documents:attachments-detail", attachment_id))
    client.logout()
    unseen = client.get(api_path("documents:attachments-detail", attachment_id))

    assert seen.status_code == 200 and "X-Accel-Redirect" in seen
    assert unseen.status_code == 404


@pytest.mark.django_db
def test_an_image_a_published_text_shows_is_anyones_to_see(client, writer):
    attachment_id = _upload(client, _image()).json()["id"]
    version = published().document.new_draft()
    version.texts.create(language="en", body=_shown(attachment_id))
    version.publish()
    client.logout()

    assert client.get(api_path("documents:attachments-detail", attachment_id)).status_code == 200


@pytest.mark.django_db
def test_one_image_being_published_shows_no_other(client, writer):
    shown = _upload(client, _image()).json()["id"]
    unshown = _upload(client, _image("other.png", "JPEG")).json()["id"]
    version = published().document.new_draft()
    version.texts.create(language="en", body=_shown(shown))
    version.publish()
    draft = version.document.new_draft()
    draft.texts.create(language="en", body=_shown(unshown))
    client.logout()

    assert client.get(api_path("documents:attachments-detail", shown)).status_code == 200
    assert client.get(api_path("documents:attachments-detail", unshown)).status_code == 404


@pytest.mark.django_db
def test_an_unknown_image_is_not_found(client):
    assert client.get(api_path("documents:attachments-detail", "00000000-0000-0000-0000-000000000000")).status_code == 404
