"""Images in isik's libraries: uploaded by the permission's holders{% if cookiecutter.legal_documents != "excluded" %}, seen by anyone once a published document's
text shows one{% endif %}."""

import dataclasses
import io

import pytest
{%- if cookiecutter.legal_documents != "excluded" %}
from django.contrib.auth.models import Permission as PermissionRow
{%- endif %}
from isik.django.apps.attachments.libraries import libraries
from PIL import Image{% set documents = cookiecutter.legal_documents != "excluded" %}

from apps.attachments.libraries import {% if cookiecutter.legal_documents not in ("none", "excluded") %}LEGAL{% else %}SHARED{% endif %} as MAIN
from apps.attachments.models.attachment import Attachment
from apps.common.links import api_path
{%- if documents %}
from apps.documents.tests.conftest import published
from apps.users.permissions import Permission
from conftest import versioned
{%- endif %}


ATTACHMENTS = api_path("attachments:attachments-list")
{%- if documents %}
# The field a document's text keeps its images in; with no documents, an upload names no field.
BODY = "documents.DocumentText.body"
{%- else %}
BODY = None
{%- endif %}


def _image(name="dot.png", kind="PNG"):
    data = io.BytesIO()
    Image.new("RGB", (2, 2), "red").save(data, kind)
    data.seek(0)
    data.name = name
    return data


def _upload(client, file, libraries=(MAIN.key,), field=BODY):
    given = {"file": file, "libraries": list(libraries)}
    return client.post(ATTACHMENTS, given if field is None else {**given, "field": field})


def _file(attachment_id):
    return api_path("attachments:attachments-file", attachment_id)
{%- if documents %}


def _shown(attachment_id):
    return {
        "format": "tiptap",
        "doc": {"type": "doc", "content": [{"type": "image", "attrs": {"src": None, "attachment": attachment_id}}]},
    }
{%- endif %}


@pytest.mark.django_db
def test_the_permissions_holder_uploads_an_image_into_a_library(client, writer):
    response = _upload(client, _image())

    assert response.status_code == 201
    body = response.json()
    assert (body["name"], body["content_type"], body["libraries"]) == ("dot.png", "image/png", [MAIN.key])
    attachment = Attachment.objects.get()
    # Where the text's field keeps its uploads, a directory of its own per file.
    assert attachment.path == f"attachments/{attachment.pk}/dot.png"
    assert body["uses"] == []


@pytest.mark.django_db
def test_a_second_file_of_the_same_name_in_a_library_is_refused(client, writer):
    _upload(client, _image())

    response = _upload(client, _image())

    assert response.status_code == 400
    assert response.json()["code"] == "name_taken"


@pytest.mark.django_db
def test_only_an_image_every_browser_shows_is_taken(client, writer):
    response = _upload(client, _image("dot.tiff", "TIFF"))

    assert response.status_code == 400
    assert response.json() == {
        "detail": "Only a PNG, JPEG, GIF or WebP image can go in a document.",
        "code": "content_type",
    }
    assert not Attachment.objects.exists()


@pytest.mark.django_db
def test_an_upload_without_a_file_is_refused_as_isik_refuses_it(client, writer):
    response = client.post(ATTACHMENTS, {"libraries": [MAIN.key]})

    assert response.status_code == 400
    assert not Attachment.objects.exists()


@pytest.mark.django_db
def test_what_the_bytes_are_decides_not_what_the_upload_claims(client, writer):
    assert _upload(client, _image("dot.png", "TIFF")).status_code == 400
    assert _upload(client, _image("dot.jpg", "PNG")).json()["content_type"] == "image/png"


@pytest.mark.django_db
def test_text_that_is_no_image_at_all_is_refused(client, writer):
    text = io.BytesIO(b"<svg xmlns='http://www.w3.org/2000/svg'/>")
    text.name = "dot.svg"

    assert _upload(client, text).json()["code"] == "content_type"


@pytest.mark.django_db
@pytest.mark.parametrize(("over", "status"), [(0, 201), (1, 400)])
def test_the_librarys_size_limit_holds_to_the_byte(client, writer, monkeypatch, over, status):
    image = _image()
    size = len(image.getvalue())
    monkeypatch.setitem(libraries, MAIN.key, dataclasses.replace(MAIN, max_size=size - over))

    response = _upload(client, image)

    assert response.status_code == status
    if status == 400:
        assert response.json()["code"] == "size"
{%- if documents %}


@pytest.mark.django_db
def test_the_text_field_takes_no_file_from_outside_its_libraries(client, writer, monkeypatch):
    monkeypatch.setitem(libraries, "brand", dataclasses.replace(MAIN, key="brand"))

    response = _upload(client, _image(), libraries=["brand"])

    assert response.status_code == 400
    assert response.json()["code"] == "library"
{%- endif %}


@pytest.mark.django_db
def test_staff_without_the_permission_list_but_upload_nothing(client, looking):
    assert _upload(client, _image()).status_code == 403
    assert client.get(ATTACHMENTS).status_code == 200


@pytest.mark.django_db
def test_somebody_not_staff_sees_no_list(client, signed_in):
    assert client.get(ATTACHMENTS).status_code == 403
{%- if cookiecutter.legal_documents not in ("none", "excluded") %}


@pytest.mark.django_db
def test_the_list_narrows_to_a_library_and_to_what_nothing_shows(client, writer):
    shown = _upload(client, _image()).json()["id"]
    _upload(client, _image("loose.png"), libraries=["shared"])
    version = published().document.new_draft()
    version.texts.create(language="en", body=_shown(shown))

    def names(query):
        return [each["name"] for each in client.get(ATTACHMENTS, query).json()["results"]]

    assert names({"library": "legal"}) == ["dot.png"]
    assert names({"unused": "true"}) == ["loose.png"]
    assert client.get(api_path("attachments:attachments-detail", shown)).json()["uses"] == [
        {"model": "documents.DocumentText", "id": str(version.texts.get().pk), "field": "body"}
    ]
{%- endif %}
{%- if documents %}


@pytest.mark.django_db
def test_an_image_only_a_draft_shows_is_staffs_alone_to_see(client, writer):
    writer.user_permissions.add(PermissionRow.objects.get(codename=Permission.DOCUMENTS_MANAGE_LEGAL))
    attachment_id = _upload(client, _image()).json()["id"]
    draft = published().new_draft()
    text = draft.texts.get()
    client.patch(
        api_path("documents:document-texts-detail", text.pk),
        {"body": _shown(attachment_id)},
        content_type="application/json",
        headers=versioned(text),
    )

    seen = client.get(_file(attachment_id))
    client.logout()
    unseen = client.get(_file(attachment_id))

    assert seen.status_code == 200 and "X-Accel-Redirect" in seen
    assert unseen.status_code == 404


@pytest.mark.django_db
def test_an_image_a_published_text_shows_is_anyones_to_see(client, writer):
    attachment_id = _upload(client, _image()).json()["id"]
    version = published().document.new_draft()
    version.texts.create(language="en", body=_shown(attachment_id))
    version.publish()
    client.logout()

    assert client.get(_file(attachment_id)).status_code == 200


@pytest.mark.django_db
def test_one_image_being_published_shows_no_other(client, writer):
    shown = _upload(client, _image()).json()["id"]
    unshown = _upload(client, _image("other.jpg", "JPEG")).json()["id"]
    version = published().document.new_draft()
    version.texts.create(language="en", body=_shown(shown))
    version.publish()
    draft = version.document.new_draft()
    draft.texts.create(language="en", body=_shown(unshown))
    client.logout()

    assert client.get(_file(shown)).status_code == 200
    assert client.get(_file(unshown)).status_code == 404
{%- else %}


@pytest.mark.django_db
def test_an_image_is_staffs_alone_to_see_with_no_document_to_show_it(client, writer):
    attachment_id = _upload(client, _image()).json()["id"]

    seen = client.get(_file(attachment_id))
    client.logout()
    unseen = client.get(_file(attachment_id))

    assert seen.status_code == 200 and "X-Accel-Redirect" in seen
    assert unseen.status_code == 404
{%- endif %}


@pytest.mark.django_db
def test_an_unknown_image_is_not_found(client):
    assert client.get(_file("00000000-0000-0000-0000-000000000000")).status_code == 404
{%- if cookiecutter.legal_documents not in ("none", "excluded") %}


@pytest.mark.django_db
def test_an_image_a_text_shows_cannot_be_deleted_nor_taken_from_its_only_library(client, writer):
    shown = _upload(client, _image()).json()["id"]
    published().document.new_draft().texts.create(language="en", body=_shown(shown))
    attachment = Attachment.objects.get(pk=shown)
    detail = api_path("attachments:attachments-detail", shown)

    deleted = client.delete(detail, headers=versioned(attachment))
    removed = client.post(api_path("attachments:attachments-remove-library", shown), {"library": "legal"})

    assert (deleted.status_code, deleted.json()["code"]) == (400, "in_use")
    assert (removed.status_code, removed.json()["code"]) == (400, "in_use")
    # Shared too, it may leave legal: the text still reaches it.
    client.post(api_path("attachments:attachments-add-library", shown), {"library": "shared"})
    assert client.post(api_path("attachments:attachments-remove-library", shown), {"library": "legal"}).json()[
        "libraries"
    ] == ["shared"]
{%- endif %}


@pytest.mark.django_db
def test_the_list_finds_a_file_by_part_of_its_name(client, writer):
    _upload(client, _image("company-logo.png"))
    _upload(client, _image("signature.png"))

    names = [row["name"] for row in client.get(ATTACHMENTS, {"search": "logo"}).json()["results"]]

    assert names == ["company-logo.png"]


@pytest.mark.django_db
def test_a_files_history_lists_its_renaming(client, writer):
    uploaded = _upload(client, _image("old.png")).json()
    attachment = Attachment.objects.get(pk=uploaded["id"])
    attachment.name = "new.png"
    attachment.save()

    events = client.get(api_path("attachments:attachments-history", uploaded["id"])).json()["results"]

    assert [event["action"] for event in events] == ["update", "insert"]
    assert events[0]["changes"]["name"] == ["old.png", "new.png"]


LIBRARIES = api_path("attachments:attachment-libraries-list")
{%- if cookiecutter.legal_documents not in ("none", "excluded") %}


@pytest.mark.django_db
def test_staff_read_each_declared_library_with_its_rules_and_what_it_holds(client, writer):
    _upload(client, _image("one.png"))
    _upload(client, _image("two.png"), libraries=("legal", "shared"))

    rows = {row["key"]: row for row in client.get(LIBRARIES).json()}

    legal = rows["legal"]
    assert (legal["files"], legal["max_size"], legal["sweep_after"]) == (2, 10 * 1024 * 1024, None)
    assert legal["content_types"] == ["image/png", "image/jpeg", "image/gif", "image/webp"]
    assert legal["add_permission"] == "attachments:manage:attachment"
    assert legal["size"] == sum(row["size"] for row in client.get(ATTACHMENTS).json()["results"])
    assert (rows["shared"]["files"], rows["shared"]["sweep_after"]) == (1, 30 * 86400)
{%- endif %}


@pytest.mark.django_db
def test_a_library_that_keeps_everything_and_takes_anything_says_so(client, looking, monkeypatch):
    monkeypatch.setitem(
        libraries,
        "open",
        dataclasses.replace(
            MAIN, key="open", label=None, add_permission=None, content_types=None, max_size=None, sweep_after=None
        ),
    )

    (row,) = [row for row in client.get(LIBRARIES).json() if row["key"] == "open"]

    assert row == {
        "key": "open",
        "label": "open",
        "add_permission": None,
        "content_types": None,
        "max_size": None,
        "sweep_after": None,
        "files": 0,
        "size": 0,
    }


def test_nobody_but_staff_reads_the_libraries(client, signed_in):
    assert client.get(LIBRARIES).status_code == 403
