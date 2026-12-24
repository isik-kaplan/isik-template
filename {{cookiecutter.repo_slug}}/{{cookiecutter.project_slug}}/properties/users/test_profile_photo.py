"""Photos: an upload is refused in words or drawn afresh, and the files kept are those people are shown with."""

import io

import pytest
from django.core.files.storage import Storage, default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import override_settings
from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.permissions.rows import rows_named
from PIL import Image
from rest_framework.exceptions import ValidationError

from apps.common.links import api_path
from apps.users import profile_photo
from apps.users.api.serializers.profile_photo import ProfilePhotoSerializer
from apps.users.models.profile_photo import ProfilePhoto
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.profile_photo import set_photo
from conftest import versioned


OWN = "/v0/users/me/photo/"


def picture(kind="PNG", size=(4, 4), mode="RGB"):
    written = io.BytesIO()
    Image.new(mode, size).save(written, format=kind)
    return written.getvalue()


def _asked(content):
    """What the API makes of an upload of `content`: the picture kept, or the code it is refused with."""
    asked = ProfilePhotoSerializer(data={"photo": SimpleUploadedFile("me", content)})
    try:
        asked.is_valid(raise_exception=True)
    except ValidationError as refused:
        return None, refused.get_codes()["photo"][0]
    return Image.open(io.BytesIO(asked.validated_data["photo"])), None


@example(content=b"<svg onload='alert(1)'/>")
@given(content=st.binary(min_size=1, max_size=200))
def test_bytes_that_are_no_picture_are_refused_as_that(content):
    assert _asked(content) == (None, "not_an_image")


KINDS = st.sampled_from([("JPEG", "RGB"), ("PNG", "RGBA"), ("PNG", "P"), ("PNG", "L"), ("WEBP", "RGB"), ("GIF", "P")])


# Each limit on both sides of it, and a kind that isn't taken.
@example(kind=("PNG", "RGB"), size=(5, 4), most_pixels=20, spare_bytes=0)
@example(kind=("PNG", "RGB"), size=(5, 4), most_pixels=19, spare_bytes=0)
@example(kind=("PNG", "RGB"), size=(5, 4), most_pixels=20, spare_bytes=-1)
@example(kind=("GIF", "P"), size=(5, 4), most_pixels=20, spare_bytes=0)
@given(
    kind=KINDS,
    size=st.tuples(st.integers(1, 40), st.integers(1, 40)),
    most_pixels=st.integers(1, 1600),
    spare_bytes=st.integers(-2, 2),
)
def test_a_picture_within_the_limits_becomes_a_plain_square_and_any_other_is_refused(
    kind, size, most_pixels, spare_bytes
):
    content = picture(kind[0], size, kind[1])
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(profile_photo, "MAXIMUM_PIXELS", most_pixels)
        patch.setattr(profile_photo, "MAXIMUM_BYTES", len(content) + spare_bytes)
        made, code = _asked(content)

    if spare_bytes < 0:
        assert code == "too_big"
    elif kind[0] == "GIF":
        assert code == "not_an_image"
    elif size[0] * size[1] > most_pixels:
        assert code == "too_many_pixels"
    else:
        assert (made.format, made.size, dict(made.getexif())) == ("JPEG", (512, 512), {})


def _change(client, act, person):
    headers = versioned(person)
    if act == "set":
        body = encode_multipart(BOUNDARY, {"photo": SimpleUploadedFile("me.png", picture())})
        return client.put(OWN, body, content_type=MULTIPART_CONTENT, headers=headers)
    return client.delete(OWN if act == "remove" else f"/v0/users/{person.pk}/photo/", headers=headers)


@pytest.mark.django_db
@example(acts=["set", "set", "remove", "remove"], on=True, superuser=False)
@example(acts=["set", "taken down"], on=True, superuser=False)
@example(acts=["set", "taken down"], on=True, superuser=True)
@example(acts=["set", "remove", "taken down"], on=False, superuser=False)
@given(
    acts=st.lists(st.sampled_from(["set", "remove", "taken down"]), max_size=4),
    on=st.booleans(),
    superuser=st.booleans(),
)
def test_the_files_kept_are_those_people_are_shown_with(client, acts, on, superuser):
    with transaction.atomic(), override_settings(PROFILE_PHOTO=on):
        person = User.objects.create_user(email="person@example.test", is_superuser=superuser)
        manager = User.objects.create_user(email="manager@example.test")
        manager.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
        shown, named = False, set()
        for act in acts:
            client.force_login(manager if act == "taken down" else person)
            answered = _change(client, act, person).status_code
            refused = not on or (act == "taken down" and superuser)
            assert (answered == 403) is refused
            if not refused:
                shown = act == "set"
            named |= set(ProfilePhoto.objects.values_list("image", flat=True))

        kept = set(ProfilePhoto.objects.values_list("image", flat=True))
        assert len(kept) == shown
        assert {name for name in named if default_storage.exists(name)} == kept
        client.force_login(person)
        assert (client.get(api_path("users:users-me")).json()["photo"] is not None) is (shown and on)
        assert client.get(f"/v0/users/{person.pk}/photo/").status_code == (200 if shown and on else 404)
        client.force_login(manager)
        assert (client.get(api_path("users:users-detail", person.pk)).json()["photo"] is not None) is (shown and on)
        transaction.set_rollback(True)


@pytest.mark.django_db
@pytest.mark.parametrize("fails", [True, False])
def test_a_photo_whose_file_could_not_be_kept_is_no_photo_and_one_gone_meanwhile_keeps_no_file(fails):
    person = User.objects.create_user(email="person@example.test")
    save = Storage.save
    names = []

    def meanwhile(self, name, content, **kwargs):
        names.append(name)
        if fails:
            raise OSError("the disk is full")
        ProfilePhoto.objects.all().delete()
        return save(self, name, content, **kwargs)

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(Storage, "save", meanwhile)
        if fails:
            with pytest.raises(OSError):
                set_photo(person, b"jpeg")
        else:
            set_photo(person, b"jpeg")

    assert not ProfilePhoto.objects.exists()
    assert not default_storage.exists(names[0])
