"""A person's photo: drawn afresh from what they upload, seen by whoever sees their account, and gone with its file."""

import io
import struct
import zlib
from functools import partial

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import Storage, default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
{% if cookiecutter.personal_access_tokens != "excluded" -%}
from django.test import Client
{% endif -%}
from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart
from isik.django.apps.accounts.deletion import delete_account
from PIL import Image

from apps.common.links import api_path
from apps.users import profile_photo
from apps.users.deletion import DELETION_BACKENDS
from apps.users.models.profile_photo import ProfilePhoto
from apps.users.models.user import User
from apps.users.permissions import Permission
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.profile_photo import remove_photo, set_photo, squared
from conftest import versioned


OWN = "/v0/users/me/photo/"
RED, BLUE = (255, 0, 0), (0, 0, 255)


def picture(kind="PNG", size=(4, 4), color=RED, mode="RGB", **saved):
    written = io.BytesIO()
    Image.new(mode, size, color).save(written, format=kind, **saved)
    return written.getvalue()


def upload(content, name="me.png", content_type="image/png"):
    return SimpleUploadedFile(name, content, content_type=content_type)


def drawn(content):
    return Image.open(io.BytesIO(squared(upload(content))))


def nearly(pixel, color):
    return all(abs(is_ - wanted) < 12 for is_, wanted in zip(pixel, color, strict=True))


def _of(person):
    return f"/v0/users/{person.pk}/photo/"


def _put(client, person, content, **headers):
    return client.put(
        OWN,
        encode_multipart(BOUNDARY, {"photo": upload(content)}),
        content_type=MULTIPART_CONTENT,
        headers={**versioned(person), **headers},
    )


def _file_of(person):
    return ProfilePhoto.objects.get(user=person).image.name


@pytest.fixture
def bob(db):
    person = User.objects.create_user(username="bob", email="bob@example.test")
    set_photo(person, picture("JPEG"))
    return person


@pytest.fixture
def manager(signed_in):
    signed_in.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_MANAGE_USER))
    return signed_in


# What the server makes of an upload.


@pytest.mark.parametrize("kind", ["JPEG", "PNG", "WEBP"])
def test_each_kind_taken_becomes_the_same_square_jpeg(kind):
    made = drawn(picture(kind, size=(30, 20)))

    assert (made.format, made.mode, made.size) == ("JPEG", "RGB", (512, 512))
    assert nearly(made.getpixel((256, 256)), RED)
    assert made.quantization == Image.open(io.BytesIO(picture("JPEG", quality=85))).quantization


def test_the_middle_of_a_wide_picture_is_kept():
    wide = Image.new("RGB", (90, 30), BLUE)
    wide.paste(RED, (30, 0, 60, 30))
    written = io.BytesIO()
    wide.save(written, format="PNG")

    made = drawn(written.getvalue())

    assert nearly(made.getpixel((20, 256)), RED) and nearly(made.getpixel((490, 256)), RED)


def test_nothing_the_file_said_about_itself_goes_along_and_it_is_turned_upright():
    exif = Image.Exif()
    exif[0x0112] = 3  # Upside down.
    exif[0x010F] = "A camera"
    exif.get_ifd(0x8825)[2] = (41.0, 1.0, 2.0)
    upside_down = Image.new("RGB", (40, 40), RED)
    upside_down.paste(BLUE, (0, 20, 40, 40))
    written = io.BytesIO()
    upside_down.save(written, format="JPEG", exif=exif, comment=b"at home", quality=95)
    assert Image.open(io.BytesIO(written.getvalue())).getexif()[0x010F] == "A camera"

    made = drawn(written.getvalue())

    assert dict(made.getexif()) == {}
    assert set(made.info) <= {"jfif", "jfif_version", "jfif_unit", "jfif_density"}
    assert nearly(made.getpixel((256, 40)), BLUE) and nearly(made.getpixel((256, 470)), RED)


def test_what_was_see_through_is_white():
    assert nearly(drawn(picture("PNG", color=(0, 0, 0, 0), mode="RGBA")).getpixel((256, 256)), (255, 255, 255))


NOT_AN_IMAGE = ("not_an_image", "That isn't a JPEG, PNG or WebP picture.")
TOO_BIG = ("too_big", "That picture is too big: 10 MB at most.")
TOO_MANY_PIXELS = ("too_many_pixels", "That picture has too many pixels: 25 million at most.")


def _refusal(content):
    with pytest.raises(ValidationError) as refused:
        squared(upload(content))
    return refused.value.code, refused.value.message


@pytest.mark.parametrize(
    "content",
    [
        b"not a picture",
        b"<html><script>alert(1)</script></html>",
        b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        picture("GIF"),
        picture("BMP"),
        picture("JPEG", size=(200, 200))[:400],
    ],
    ids=["text", "html", "svg", "gif", "bmp", "cut short"],
)
def test_what_the_bytes_are_decides_whatever_the_upload_calls_itself(content):
    assert _refusal(content) == NOT_AN_IMAGE


def test_a_file_is_taken_up_to_the_most_bytes_and_no_further(monkeypatch):
    assert profile_photo.MAXIMUM_BYTES == 10 * 1024 * 1024
    content = picture()
    monkeypatch.setattr(profile_photo, "MAXIMUM_BYTES", len(content))
    assert squared(upload(content))

    monkeypatch.setattr(profile_photo, "MAXIMUM_BYTES", len(content) - 1)
    assert _refusal(content) == TOO_BIG


def test_a_picture_is_taken_up_to_the_most_pixels_and_no_further(monkeypatch):
    assert profile_photo.MAXIMUM_PIXELS == 25_000_000
    monkeypatch.setattr(profile_photo, "MAXIMUM_PIXELS", 12)

    assert squared(upload(picture(size=(4, 3))))
    assert _refusal(picture(size=(13, 1))) == TOO_MANY_PIXELS


def _claiming(width, height):
    """A PNG of a few bytes whose header says it is this large, as a decompression bomb's does."""

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(b"")) + chunk(b"IEND", b"")


@pytest.mark.parametrize("side", [6_000, 30_000], ids=["over ours", "over Pillow's own"])
def test_a_bomb_is_refused_by_what_its_header_claims_before_it_is_decoded(side):
    assert _refusal(_claiming(side, side)) == TOO_MANY_PIXELS


# Setting and removing one's own.


@pytest.mark.django_db
def test_somebody_sets_their_photo_and_is_shown_with_it(client, signed_in):
    before = versioned(signed_in)

    response = _put(client, signed_in, picture())

    photo = ProfilePhoto.objects.get(user=signed_in)
    path = f"{_of(signed_in)}?v={photo.pk}"
    assert response.status_code == 200
    assert (response.json()["photo"], response.json()["photos_on"]) == (path, True)
    assert response["ETag"] == versioned(signed_in)["If-Match"] != before["If-Match"]
    assert photo.image.name == f"profile-photos/{photo.pk}.jpg"
    with default_storage.open(photo.image.name) as kept:
        assert Image.open(kept).size == (512, 512)
    assert client.get(api_path("users:users-me")).json()["photo"] == path


@pytest.mark.django_db
def test_another_photo_takes_the_place_and_the_file_of_the_one_before(client, signed_in):
    _put(client, signed_in, picture())
    first = _file_of(signed_in)

    assert _put(client, signed_in, picture(color=BLUE)).status_code == 200

    second = _file_of(signed_in)
    assert first != second
    assert (default_storage.exists(first), default_storage.exists(second)) == (False, True)


@pytest.mark.django_db
def test_removing_it_shows_them_without_one_and_deletes_the_file(client, signed_in):
    _put(client, signed_in, picture())
    name = _file_of(signed_in)

    response = client.delete(OWN, headers=versioned(signed_in))

    assert (response.status_code, response.json()["photo"]) == (200, None)
    assert response["ETag"] == versioned(signed_in)["If-Match"]
    assert not default_storage.exists(name)


@pytest.mark.django_db
@pytest.mark.parametrize("method", ["put", "delete"])
def test_a_change_names_the_version_it_was_made_against(client, signed_in, method):
    _put(client, signed_in, picture())
    name = _file_of(signed_in)
    body = encode_multipart(BOUNDARY, {"photo": upload(picture())})

    unsaid = getattr(client, method)(OWN, body, content_type=MULTIPART_CONTENT)
    stale = getattr(client, method)(OWN, body, content_type=MULTIPART_CONTENT, headers={"If-Match": '"stale"'})

    assert (unsaid.status_code, stale.status_code) == (428, 412)
    # The person as `me` shows them, so a client can carry on from there.
    assert stale.json()["current"]["photos_on"] is True
    assert _file_of(signed_in) == name


@pytest.mark.django_db
def test_a_refused_upload_says_why_and_leaves_the_photo_there(client, signed_in):
    _put(client, signed_in, picture())
    name = _file_of(signed_in)

    response = _put(client, signed_in, b"not a picture")

    assert response.status_code == 400
    assert response.json() == {"photo": [{"message": NOT_AN_IMAGE[1], "code": "not_an_image"}]}
    assert _file_of(signed_in) == name


@pytest.mark.django_db
def test_nobody_signed_out_changes_or_loads_one(client, bob):
    assert client.put(OWN).status_code in (401, 403)
    assert client.get(_of(bob)).status_code in (401, 403)


# Loading one.


@pytest.mark.django_db
@pytest.mark.usefixtures("on_disk")
def test_a_photo_is_left_to_nginx_as_a_picture_only_its_viewers_browser_keeps(client, signed_in):
    _put(client, signed_in, picture())

    response = client.get(_of(signed_in))

    assert response.status_code == 200
    assert response["X-Accel-Redirect"] == f"/internal/media/{_file_of(signed_in)}"
    assert response["Content-Type"] == "image/jpeg"
    assert response["Cache-Control"] == "private, max-age=86400"


@pytest.mark.django_db
def test_somebody_elses_photo_is_for_whoever_may_see_their_account(client, signed_in, bob):
    unseen = client.get(_of(bob))
    User.objects.filter(pk=signed_in.pk).update(is_staff=True)

    assert (unseen.status_code, client.get(_of(bob)).status_code) == (404, 200)


@pytest.mark.django_db
def test_somebody_without_one_has_none_to_load(client, signed_in):
    assert client.get(_of(signed_in)).status_code == 404
    assert client.get(api_path("users:users-me")).json()["photo"] is None
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_a_token_loads_a_photo_and_changes_none(alice):
    set_photo(alice, picture("JPEG"))
    header = {"HTTP_AUTHORIZATION": f"Bearer {make_token(user=alice, scopes=[], name='CI').issued_token}"}

    assert Client().get(_of(alice), **header).status_code == 200
    assert Client().delete(OWN, headers=versioned(alice), **header).status_code in (401, 403)
    assert ProfilePhoto.objects.filter(user=alice).exists()
{%- endif %}


@pytest.mark.django_db
def test_the_people_list_and_page_carry_it_in_one_query(client, manager, bob, django_assert_max_num_queries):
    path = f"{_of(bob)}?v={ProfilePhoto.objects.get(user=bob).pk}"
    people = {row["id"]: row for row in client.get(api_path("users:users-list")).json()["results"]}

    assert people[str(bob.pk)]["photo"] == path
    assert people[str(manager.pk)]["photo"] is None
    assert client.get(api_path("users:users-detail", bob.pk)).json()["photo"] == path

    with django_assert_max_num_queries(100) as few:
        client.get(api_path("users:users-list"))
    for at in range(5):
        set_photo(User.objects.create_user(email=f"p{at}@example.test"), picture("JPEG"))
    with django_assert_max_num_queries(len(few.captured_queries)):
        client.get(api_path("users:users-list"))


# Staff.


@pytest.mark.django_db
def test_a_manager_removes_somebodys_photo_and_it_is_audited(client, manager, bob, audited):
    name = _file_of(bob)

    response = client.delete(_of(bob), headers=versioned(bob))

    assert (response.status_code, response.content) == (204, b"")
    assert not default_storage.exists(name)
    assert ("profile_photo.removed", str(bob.pk), str(manager.pk)) in [
        (line["event"], line.get("user"), line.get("staff")) for line in audited
    ]


@pytest.mark.django_db
def test_a_manager_sets_nobodys(client, manager, bob):
    body = encode_multipart(BOUNDARY, {"photo": upload(picture())})

    assert client.put(_of(bob), body, content_type=MULTIPART_CONTENT, headers=versioned(bob)).status_code == 405


@pytest.mark.django_db
def test_a_page_loaded_before_another_photo_removes_nothing(client, manager, bob):
    response = client.delete(_of(bob), headers={"If-Match": '"stale"'})

    assert response.status_code == 412
    # The person as the people page shows them.
    assert response.json()["current"]["is_active"] is True
    assert ProfilePhoto.objects.filter(user=bob).exists()


@pytest.mark.django_db
def test_staff_who_do_not_manage_accounts_remove_nothing(client, signed_in, bob):
    User.objects.filter(pk=signed_in.pk).update(is_staff=True)

    response = client.delete(_of(bob), headers=versioned(bob))

    assert (response.status_code, response.json()["detail"]) == (403, "You cannot manage other people's accounts.")
    assert ProfilePhoto.objects.filter(user=bob).exists()


@pytest.mark.django_db
def test_only_a_superuser_removes_a_superusers(client, manager, bob):
    User.objects.filter(pk=bob.pk).update(is_superuser=True)

    refused = client.delete(_of(bob), headers=versioned(bob))
    kept = ProfilePhoto.objects.filter(user=bob).exists()
    User.objects.filter(pk=manager.pk).update(is_superuser=True)
    done = client.delete(_of(bob), headers=versioned(bob))

    detail = "Only a superuser changes a superuser's account."
    assert (refused.status_code, refused.json()) == (403, {"detail": detail, "code": "superusers_only"})
    assert (kept, done.status_code) == (True, 204)


# Switched off.


@pytest.mark.django_db
def test_switched_off_a_photo_is_hidden_and_kept_and_no_change_is_taken(client, manager, bob, settings):
    _put(client, manager, picture())
    settings.PROFILE_PHOTO = False

    me = client.get(api_path("users:users-me")).json()
    refused = [
        _put(client, manager, picture()),
        client.delete(OWN, headers=versioned(manager)),
        client.delete(_of(bob), headers=versioned(bob)),
    ]

    assert (me["photo"], me["photos_on"]) == (None, False)
    assert client.get(api_path("users:users-detail", bob.pk)).json()["photo"] is None
    assert client.get(_of(manager)).status_code == 404
    assert {(each.status_code, each.json()["detail"]) for each in refused} == {
        (403, "Profile photos are switched off here.")
    }
    settings.PROFILE_PHOTO = True
    assert client.get(_of(manager)).status_code == 200
    assert client.get(_of(bob)).status_code == 200


# The file.


@pytest.mark.django_db
def test_no_file_is_written_before_the_save_commits(alice, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks() as callbacks:
        set_photo(alice, b"jpeg")
    name = _file_of(alice)
    written_early = default_storage.exists(name)
    for callback in callbacks:
        callback()

    assert (written_early, default_storage.exists(name)) == (False, True)


@pytest.mark.django_db
def test_a_photo_gone_before_its_file_was_written_leaves_no_file(alice, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks() as callbacks:
        set_photo(alice, b"jpeg")
    name = _file_of(alice)
    with django_capture_on_commit_callbacks(execute=True):
        remove_photo(alice)
    for callback in callbacks:
        callback()

    assert not default_storage.exists(name)


@pytest.mark.django_db
def test_a_file_the_storage_refuses_leaves_no_photo_that_shows_nothing(alice, monkeypatch):
    def refusing(self, name, content, **kwargs):
        raise OSError("the disk is full")

    monkeypatch.setattr(Storage, "save", refusing)

    with pytest.raises(OSError, match="the disk is full"):
        set_photo(alice, b"jpeg")
    assert not ProfilePhoto.objects.filter(user=alice).exists()


@pytest.mark.django_db
def test_an_old_file_that_will_not_go_never_stops_the_new_one(bob, django_capture_on_commit_callbacks):
    before = len(connection.run_on_commit)
    set_photo(bob, b"jpeg")

    # What Django keeps of each: its savepoints, the callback, and whether its failure is logged and passed over.
    ours = [each for each in connection.run_on_commit[before:] if isinstance(each[1], partial)]
    assert [(callback.func.__name__, robust) for _, callback, robust in ours] == [("delete", True), ("_store", False)]


@pytest.mark.django_db
@pytest.mark.parametrize("mode", sorted(DELETION_BACKENDS))
def test_deleting_the_account_deletes_the_photo_and_its_file(bob, settings, mode):
    django = settings.ISIK["DJANGO"]
    accounts = {**django["ACCOUNTS"], "DELETION_BACKEND": DELETION_BACKENDS[mode]}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**django, "ACCOUNTS": accounts}}
    name = _file_of(bob)

    delete_account(bob)

    assert not ProfilePhoto.objects.exists()
    assert not default_storage.exists(name)
    assert User.objects.filter(pk=bob.pk).exists() is (mode == "anonymize")


@pytest.mark.django_db
def test_a_photo_is_only_ever_the_one_file_of_its_row(alice):
    default_storage.save("profile-photos/somebody-elses.jpg", ContentFile(b"theirs"))
    set_photo(alice, b"mine")
    remove_photo(alice)

    assert default_storage.exists("profile-photos/somebody-elses.jpg")
